import { HttpStatus, Injectable } from '@nestjs/common';
import type { LibraryResource, Prisma } from '@educore/database';
import {
  LIBRARY_FILE_MAX_BYTES,
  type LibraryKind,
  type LibraryListQuery,
  type LibraryOverviewDto,
  type LibraryResourceDto,
  type LibraryResourceInput,
  type PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { PermissionService } from '../../core/auth/permission.service';
import { currentContext, withTenant } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { StructureService } from '../academics/structure.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { LibraryAudit as A, LibraryPermissions as P } from './library.permissions';
import { LibraryRepository } from './library.repository';

/**
 * Bibliothèque numérique (module 22, PRD module 11) : documents, vidéos et liens, ouverts à tout l'établissement ou
 * à certaines formations. Droit complet (direction, enseignants…) : tout le catalogue ; étudiant (policy) : les
 * ressources générales et celles de ses formations en cours. Fichiers servis par l'API après ce contrôle.
 */
@Injectable()
export class LibraryService {
  constructor(
    private readonly repository: LibraryRepository,
    private readonly storage: StorageService,
    private readonly structure: StructureService,
    private readonly students: StudentsService,
    private readonly access: TeachersAccess,
    private readonly audit: AuditService,
    private readonly permissions: PermissionService,
  ) {}

  /** Filtre de visibilité : null = tout le catalogue. */
  private async visibility(): Promise<Prisma.LibraryResourceWhereInput | null> {
    if ((await this.access.hasFull(P.read)) || (await this.access.hasFull(P.manage))) return null;
    const userId = currentUserId();
    const programs = userId ? await this.students.ownProgramIds(userId) : [];
    return {
      OR: [
        { programIds: { isEmpty: true } },
        ...(programs.length ? [{ programIds: { hasSome: programs } }] : []),
      ],
    };
  }

  /** Droit d'ajouter des ressources : complet (direction) ou limité à ses propres ressources (enseignant). */
  private canAdd(): boolean {
    return currentContext().permissions?.has(P.manage) ?? false;
  }

  /** Ressources modifiables : toutes (droit complet), celles de l'auteur (droit limité), aucune sinon. */
  private async manageScope(): Promise<'all' | 'own' | 'none'> {
    if (!this.canAdd()) return 'none';
    return (await this.access.hasFull(P.manage)) ? 'all' : 'own';
  }

  private async assertCanManage(row: LibraryResource): Promise<void> {
    const scope = await this.manageScope();
    if (scope === 'all' || (scope === 'own' && row.createdById === currentUserId())) return;
    throw new ApiException(
      HttpStatus.FORBIDDEN,
      'NOT_AUTHOR',
      'Seul l’auteur ou la direction peut modifier ou retirer cette ressource.',
    );
  }

  // ─── Catalogue public (site de l'établissement) ───

  /**
   * Vitrine du site : sans session, on voit les ressources ouvertes à tout l'établissement (titre, auteur, matière,
   * couverture), jamais leur contenu ni leur adresse ; « Lire » mène à la connexion.
   */
  async publicWithin<T>(slug: string, fn: () => Promise<T>): Promise<T> {
    const institution = await this.repository.institutionBySlug(slug);
    if (!institution) throw notFound('Établissement introuvable.');
    return withTenant(institution.id, async () => {
      if ((await this.permissions.disabledModules(institution.id)).has('library')) {
        throw notFound('Bibliothèque numérique indisponible.');
      }
      return fn();
    });
  }

  publicOverview(slug: string): Promise<LibraryOverviewDto> {
    return this.publicWithin(slug, () => this.overview());
  }

  publicList(slug: string, query: LibraryListQuery): Promise<PaginatedResult<LibraryResourceDto>> {
    return this.publicWithin(slug, async () => {
      const page = await this.list(query);
      return { ...page, data: page.data.map((r) => ({ ...r, url: null, fileName: null })) };
    });
  }

  publicCover(slug: string, id: string): Promise<StoredFileContent> {
    return this.publicWithin(slug, () => this.cover(id));
  }

  async overview(): Promise<LibraryOverviewDto> {
    const where = (await this.visibility()) ?? {};
    const rows = await this.repository.categories(where);
    return {
      categories: rows.map((r) => ({ name: r.category, count: r._count._all })),
      total: rows.reduce((n, r) => n + r._count._all, 0),
      canManage: this.canAdd(),
    };
  }

  async list(query: LibraryListQuery): Promise<PaginatedResult<LibraryResourceDto>> {
    const and: Prisma.LibraryResourceWhereInput[] = [];
    const visible = await this.visibility();
    if (visible) and.push(visible);
    if (query.category) and.push({ category: query.category });
    if (query.kind) and.push({ kind: query.kind });
    if (query.programId) and.push({ programIds: { has: query.programId } });
    if (query.q) {
      and.push({
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { author: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    const [rows, total] = await this.repository.list({ AND: and }, skipTake(query));
    return paginated(await this.dtos(rows), total, query);
  }

  async get(id: string): Promise<LibraryResourceDto> {
    const [dto] = await this.dtos([await this.visible(id)]);
    return dto!;
  }

  private async visible(id: string): Promise<LibraryResource> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Ressource introuvable.');
    const visible = await this.visibility();
    if (visible) {
      const programs = currentUserId() ? await this.students.ownProgramIds(currentUserId()!) : [];
      const open = row.programIds.length === 0 || row.programIds.some((p) => programs.includes(p));
      if (!open) throw notFound('Ressource introuvable.');
    }
    return row;
  }

  private async assertPrograms(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const names = await this.structure.programNames(ids);
    if (names.size !== new Set(ids).size) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Formation inconnue.', [
        { path: 'programIds', message: 'Formation inconnue.' },
      ]);
    }
  }

  private saveFile(upload: UploadedImage | undefined) {
    return this.storage.saveDocument(upload, {
      purpose: 'library_resource',
      formats: ['pdf', 'docx', 'pptx', 'xlsx', 'jpeg', 'png', 'webp'],
      maxBytes: LIBRARY_FILE_MAX_BYTES,
    });
  }

  async create(
    input: LibraryResourceInput,
    upload: UploadedImage | undefined,
    cover: UploadedImage | undefined,
  ): Promise<LibraryResourceDto> {
    await this.assertPrograms(input.programIds);
    const file = input.kind === 'file' ? await this.saveFile(upload) : null;
    const coverFile = cover
      ? await this.storage.saveImage(cover, { purpose: 'library_cover' })
      : null;
    const row = await this.repository.create({
      institutionId: currentInstitutionId(),
      title: input.title,
      author: input.author ?? null,
      category: input.category,
      description: input.description ?? null,
      kind: input.kind,
      fileId: file?.id ?? null,
      fileName: file ? upload?.originalname.slice(0, 200) || 'document' : null,
      url: input.kind === 'file' ? null : input.url!,
      coverFileId: coverFile?.id ?? null,
      programIds: [...new Set(input.programIds)],
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.created,
      entity: 'library_resource',
      entityId: row.id,
      after: { title: input.title, kind: input.kind, programIds: input.programIds },
    });
    return this.get(row.id);
  }

  /** Modification : le type ne change pas ; un nouveau fichier ou une nouvelle couverture remplace l'ancien. */
  async update(
    id: string,
    input: LibraryResourceInput,
    upload: UploadedImage | undefined,
    cover: UploadedImage | undefined,
  ): Promise<LibraryResourceDto> {
    const row = await this.visible(id);
    await this.assertCanManage(row);
    if (input.kind !== row.kind) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'KIND_LOCKED',
        'Le type d’une ressource ne change pas : ajoutez une nouvelle ressource.',
      );
    }
    await this.assertPrograms(input.programIds);
    const file = row.kind === 'file' && upload ? await this.saveFile(upload) : null;
    const coverFile = cover
      ? await this.storage.saveImage(cover, { purpose: 'library_cover' })
      : null;
    await this.repository.update(id, {
      title: input.title,
      author: input.author ?? null,
      category: input.category,
      description: input.description ?? null,
      ...(row.kind === 'file' ? {} : { url: input.url! }),
      ...(file
        ? { fileId: file.id, fileName: upload?.originalname.slice(0, 200) || 'document' }
        : {}),
      ...(coverFile ? { coverFileId: coverFile.id } : {}),
      programIds: [...new Set(input.programIds)],
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.updated,
      entity: 'library_resource',
      entityId: id,
      before: { title: row.title, category: row.category, programIds: row.programIds },
      after: { title: input.title, category: input.category, programIds: input.programIds },
    });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    const row = await this.visible(id);
    await this.assertCanManage(row);
    await this.repository.remove(id, currentUserId());
    await this.audit.log({
      action: A.removed,
      entity: 'library_resource',
      entityId: id,
      before: { title: row.title, kind: row.kind },
    });
  }

  async file(id: string): Promise<StoredFileContent & { fileName: string }> {
    const row = await this.visible(id);
    if (!row.fileId) throw notFound('Cette ressource n’a pas de fichier.');
    const file = await this.storage.read(row.fileId);
    if (!file) throw notFound('Fichier introuvable.');
    return { ...file, fileName: row.fileName ?? 'document' };
  }

  async cover(id: string): Promise<StoredFileContent> {
    const row = await this.visible(id);
    const file = row.coverFileId ? await this.storage.read(row.coverFileId) : null;
    if (!file) throw notFound('Pas de couverture.');
    return file;
  }

  private async dtos(rows: LibraryResource[]): Promise<LibraryResourceDto[]> {
    const [names, scope] = await Promise.all([
      this.structure.programNames(rows.flatMap((r) => r.programIds)),
      this.manageScope(),
    ]);
    const me = currentUserId();
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      author: r.author,
      category: r.category,
      description: r.description,
      kind: r.kind as LibraryKind,
      fileName: r.fileName,
      url: r.url,
      hasCover: !!r.coverFileId,
      programs: r.programIds.map((p) => ({ id: p, name: names.get(p) ?? 'Formation' })),
      createdAt: r.createdAt.toISOString(),
      canManage: scope === 'all' || (scope === 'own' && r.createdById === me),
    }));
  }
}

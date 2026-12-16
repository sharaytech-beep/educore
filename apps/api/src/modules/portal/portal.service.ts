import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import {
  MATERIAL_MAX_BYTES,
  PORTAL_ROLE_CODES,
  type CourseMaterialDto,
  type CourseMaterialInput,
  type CourseMaterialListQuery,
  type MaterialSubmissionDto,
  type MaterialSubmissionInput,
  type MaterialSubmissionsDto,
  type SubmissionFeedbackInput,
  type GuardianRightsInput,
  type PaginatedResult,
  type PortalMeDto,
  type PortalSettingsDto,
  type PortalSettingsInput,
  type SelfProfileDto,
  type SelfProfileInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { StructureService } from '../academics/structure.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { TeachersService } from '../teachers/teachers.service';
import { PortalAudit, PortalEvents } from './portal.events';
import { PortalPermissions as P } from './portal.permissions';
import { PortalRepository } from './portal.repository';

const DEFAULT_SETTINGS: PortalSettingsDto = { adultPrivacy: true, majorityAge: 18 };

/** Âge révolu à la date du jour (dates ISO `AAAA-MM-JJ`). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/**
 * Module 17 : portails étudiant, enseignant et parent (PRD Modules 16 à 18). Les écrans des portails réutilisent les
 * API des autres modules (notes, présences, finances, documents, emplois du temps), qui appliquent déjà la portée de
 * l'utilisateur et les droits de chaque lien tuteur ; ce module ajoute le profil du compte, les champs personnels
 * modifiables par l'étudiant, la confidentialité de l'étudiant majeur et les supports de cours.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly repository: PortalRepository,
    private readonly students: StudentsService,
    private readonly teachers: TeachersService,
    private readonly teachersAccess: TeachersAccess,
    private readonly structure: StructureService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly events: DomainEventsService,
  ) {}

  // ─── Profil du compte ───

  async me(): Promise<PortalMeDto> {
    const userId = currentUserId();
    if (!userId) return { portals: [], staff: false, student: null, children: [], teacher: null };
    const [{ student, children }, teacherId, roles] = await Promise.all([
      this.students.portalProfile(userId),
      this.teachersAccess.ownTeacherId(userId),
      this.repository.roleCodes(userId),
    ]);
    const portalRoles: readonly string[] = PORTAL_ROLE_CODES;
    // Rôle personnalisé (sans code) : rôle de personnel.
    const staff = roles.some((code) => !code || !portalRoles.includes(code));
    const teacher = teacherId
      ? { id: teacherId, name: await this.teachers.nameOf(teacherId) }
      : null;
    const portals: PortalMeDto['portals'] = [];
    if (student) portals.push('student');
    if (teacher) portals.push('teacher');
    if (children.length > 0) portals.push('guardian');
    return { portals, staff, student, children, teacher };
  }

  // ─── Réglages ───

  async settings(): Promise<PortalSettingsDto> {
    const row = await this.repository.findSettings();
    return row
      ? { adultPrivacy: row.adultPrivacy, majorityAge: row.majorityAge }
      : DEFAULT_SETTINGS;
  }

  async updateSettings(input: PortalSettingsInput): Promise<PortalSettingsDto> {
    const before = await this.settings();
    await this.repository.upsertSettings(currentInstitutionId(), {
      ...input,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: PortalAudit.settingsUpdated,
      entity: 'portal_settings',
      before,
      after: input,
    });
    return this.settings();
  }

  // ─── Espace de l'étudiant ───

  async profile(): Promise<SelfProfileDto> {
    const [profile, settings] = await Promise.all([this.students.selfProfile(), this.settings()]);
    return { ...profile, canRestrictGuardians: this.canRestrict(profile.birthDate, settings) };
  }

  async updateProfile(input: SelfProfileInput): Promise<SelfProfileDto> {
    await this.students.updateSelf(input);
    return this.profile();
  }

  /**
   * Confidentialité de l'étudiant majeur (prompt 17) : si l'établissement l'autorise, l'étudiant qui a atteint l'âge
   * de la majorité choisit ce que voit chacun de ses parents ou tuteurs.
   */
  async setGuardianRights(linkId: string, input: GuardianRightsInput): Promise<SelfProfileDto> {
    const [profile, settings] = await Promise.all([this.students.selfProfile(), this.settings()]);
    if (!this.canRestrict(profile.birthDate, settings)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'PRIVACY_NOT_ALLOWED',
        settings.adultPrivacy
          ? `Seul un étudiant majeur (${settings.majorityAge} ans) peut modifier l’accès de ses tuteurs.`
          : 'L’établissement ne permet pas de modifier l’accès des tuteurs.',
      );
    }
    await this.students.setOwnGuardianRights(linkId, input);
    return this.profile();
  }

  private canRestrict(birthDate: string | null, settings: PortalSettingsDto): boolean {
    if (!settings.adultPrivacy || !birthDate) return false;
    return ageOn(birthDate, todayIso()) >= settings.majorityAge;
  }

  // ─── Supports de cours ───

  /**
   * Classes dont l'utilisateur voit les supports : `null` = toutes (droit complet) ; sinon les classes de ses
   * affectations en cours (enseignant) et ses classes d'inscription (étudiant).
   */
  private async readableClassIds(): Promise<string[] | null> {
    if (await this.teachersAccess.hasFull(P.materialRead)) return null;
    const userId = currentUserId();
    if (!userId) return [];
    const [taught, own] = await Promise.all([
      this.teachersAccess.assignedClassIds(userId),
      this.students.ownClassIds(userId),
    ]);
    return [...new Set([...taught, ...own])];
  }

  async listMaterials(query: CourseMaterialListQuery): Promise<PaginatedResult<CourseMaterialDto>> {
    const classIds = await this.readableClassIds();
    const and: Prisma.CourseMaterialWhereInput[] = [];
    if (classIds) and.push({ classId: { in: classIds } });
    if (query.classId) and.push({ classId: query.classId });
    if (query.subjectId) and.push({ subjectId: query.subjectId });
    if (query.q) {
      and.push({
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    const [rows, total] = await this.repository.listMaterials({ AND: and }, skipTake(query));
    return paginated(await this.materialDtos(rows), total, query);
  }

  async publishMaterial(
    input: CourseMaterialInput,
    upload: UploadedImage | undefined,
  ): Promise<CourseMaterialDto> {
    if (!(await this.structure.classExists(input.classId))) {
      throw invalid('classId', 'Classe inconnue.');
    }
    if (input.subjectId && !(await this.structure.subjectNames([input.subjectId])).size) {
      throw invalid('subjectId', 'Matière inconnue.');
    }
    if (
      !(await this.teachersAccess.hasFull(P.materialPublish)) &&
      !(await this.teachersAccess.teacherCanAccess(input.classId, input.subjectId))
    ) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_ASSIGNED',
        'Vous ne pouvez publier que pour vos classes et vos matières.',
      );
    }
    const file = await this.storage.saveDocument(upload, {
      purpose: 'course_material',
      formats: ['pdf', 'jpeg', 'png', 'webp', 'docx', 'pptx', 'xlsx'],
      maxBytes: MATERIAL_MAX_BYTES,
    });
    const row = await this.repository.createMaterial({
      institutionId: currentInstitutionId(),
      classId: input.classId,
      subjectId: input.subjectId ?? null,
      title: input.title,
      description: input.description ?? null,
      kind: input.kind,
      dueAt: input.kind === 'exercise' && input.dueAt ? new Date(input.dueAt) : null,
      fileId: file.id,
      fileName: upload?.originalname.slice(0, 200) || 'support',
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: PortalAudit.materialPublished,
      entity: 'course_material',
      entityId: row.id,
      after: {
        classId: input.classId,
        subjectId: input.subjectId ?? null,
        title: input.title,
        kind: input.kind,
        dueAt: row.dueAt?.toISOString() ?? null,
      },
    });
    await this.repository.tx((tx) =>
      this.events.publish(tx, PortalEvents.materialPublished, {
        materialId: row.id,
        classId: row.classId,
        subjectId: row.subjectId,
        title: row.title,
        kind: row.kind,
        dueAt: row.dueAt?.toISOString() ?? null,
      }),
    );
    return this.material(row.id);
  }

  // ─── Exercices à rendre (D-107) ───

  /** L'utilisateur gère les rendus de ce support : droit complet, ou enseignant affecté à la classe et la matière. */
  private async canManage(row: { classId: string; subjectId: string | null }): Promise<boolean> {
    return (
      (await this.teachersAccess.hasFull(P.materialPublish)) ||
      (await this.teachersAccess.teacherCanAccess(row.classId, row.subjectId))
    );
  }

  private async exercise(id: string) {
    const row = await this.visibleMaterial(id);
    if (row.kind !== 'exercise') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'NOT_EXERCISE',
        'Ce support n’attend pas de rendu.',
      );
    }
    return row;
  }

  /**
   * Rendu de l'étudiant : un par exercice, remplaçable jusqu'à la date limite ; après, un premier rendu reste
   * accepté mais marqué en retard. Seul l'étudiant inscrit dans la classe rend (pas un tuteur).
   */
  async submit(
    id: string,
    input: MaterialSubmissionInput,
    upload: UploadedImage | undefined,
  ): Promise<MaterialSubmissionDto> {
    const row = await this.exercise(id);
    const userId = currentUserId();
    const studentId = userId ? await this.students.ownStudentId(userId) : null;
    if (!studentId || !(await this.students.classIdsOf(studentId)).includes(row.classId)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_IN_CLASS',
        'Seuls les étudiants de la classe rendent cet exercice.',
      );
    }
    const now = new Date();
    const late = row.dueAt !== null && now > row.dueAt;
    const existing = await this.repository.findSubmission(row.id, studentId);
    if (existing && late) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'DEADLINE_PASSED',
        'La date limite est passée : votre rendu ne peut plus être remplacé.',
      );
    }
    if (existing?.reviewedAt) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'ALREADY_REVIEWED',
        'L’enseignant a déjà commenté votre rendu : il ne peut plus être remplacé.',
      );
    }
    const file = await this.storage.saveDocument(upload, {
      purpose: 'material_submission',
      formats: ['pdf', 'jpeg', 'png', 'webp', 'docx', 'pptx', 'xlsx'],
      maxBytes: MATERIAL_MAX_BYTES,
    });
    const fileName = upload?.originalname.slice(0, 200) || 'rendu';
    const saved = await this.repository.saveSubmission(
      {
        institutionId: currentInstitutionId(),
        materialId: row.id,
        studentId,
        fileId: file.id,
        fileName,
        comment: input.comment ?? null,
        submittedAt: now,
        late,
      },
      { fileId: file.id, fileName, comment: input.comment ?? null, submittedAt: now, late },
    );
    await this.audit.log({
      action: PortalAudit.submissionSaved,
      entity: 'material_submission',
      entityId: saved.id,
      after: { materialId: row.id, studentId, late, replaced: Boolean(existing) },
    });
    return (await this.submissionDtos([saved]))[0]!;
  }

  /** Rendus d'un exercice : tous les étudiants de la classe, rendu ou non (enseignant de la classe, direction). */
  async submissions(id: string): Promise<MaterialSubmissionsDto> {
    const row = await this.exercise(id);
    if (!(await this.canManage(row))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_ASSIGNED',
        'Seul l’enseignant de la classe ou la direction voit les rendus.',
      );
    }
    const [material, roster, rows] = await Promise.all([
      this.material(row.id),
      this.students.classRoster(row.classId),
      this.repository.listSubmissions(row.id),
    ]);
    const dtos = new Map((await this.submissionDtos(rows)).map((d) => [d.studentId, d]));
    const inRoster = new Set(roster.map((s) => s.id));
    // Étudiants sortis de la classe après avoir rendu : leur rendu reste visible.
    const leftover = rows.filter((r) => !inRoster.has(r.studentId)).map((r) => r.studentId);
    const extra = leftover.length ? await this.students.portalNames(leftover) : [];
    return {
      material,
      rows: [
        ...roster.map((s) => ({
          studentId: s.id,
          matricule: s.matricule,
          name: `${s.lastName.toUpperCase()} ${s.firstName}`,
          submission: dtos.get(s.id) ?? null,
        })),
        ...extra.map((s) => ({
          studentId: s.id,
          matricule: s.matricule,
          name: s.name,
          submission: dtos.get(s.id) ?? null,
        })),
      ],
    };
  }

  /** Fichier d'un rendu : son auteur, ou l'enseignant de la classe et la direction. */
  async submissionFile(
    id: string,
    submissionId: string,
  ): Promise<StoredFileContent & { fileName: string }> {
    const row = await this.exercise(id);
    const sub = await this.repository.findSubmissionById(row.id, submissionId);
    if (!sub) throw notFound('Rendu introuvable.');
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentId(userId) : null;
    if (own !== sub.studentId && !(await this.canManage(row))) throw notFound('Rendu introuvable.');
    const file = await this.storage.read(sub.fileId);
    if (!file) throw notFound('Rendu introuvable.');
    return { ...file, fileName: sub.fileName };
  }

  /** Commentaire de l'enseignant sur un rendu ; l'étudiant est prévenu. */
  async review(
    id: string,
    submissionId: string,
    input: SubmissionFeedbackInput,
  ): Promise<MaterialSubmissionDto> {
    const row = await this.exercise(id);
    if (!(await this.canManage(row))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_ASSIGNED',
        'Seul l’enseignant de la classe ou la direction commente les rendus.',
      );
    }
    const sub = await this.repository.findSubmissionById(row.id, submissionId);
    if (!sub) throw notFound('Rendu introuvable.');
    const saved = await this.repository.setFeedback(sub.id, {
      feedback: input.feedback,
      reviewedById: currentUserId(),
    });
    await this.audit.log({
      action: PortalAudit.submissionReviewed,
      entity: 'material_submission',
      entityId: sub.id,
      before: { feedback: sub.feedback },
      after: { feedback: input.feedback },
    });
    await this.repository.tx((tx) =>
      this.events.publish(tx, PortalEvents.submissionReviewed, {
        materialId: row.id,
        studentId: sub.studentId,
        title: row.title,
      }),
    );
    return (await this.submissionDtos([saved]))[0]!;
  }

  private async submissionDtos(
    rows: Awaited<ReturnType<PortalRepository['listSubmissions']>>,
  ): Promise<MaterialSubmissionDto[]> {
    const users = await this.repository.userNames(rows.map((r) => r.reviewedById));
    const names = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
    return rows.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      fileName: r.fileName,
      comment: r.comment,
      submittedAt: r.submittedAt.toISOString(),
      late: r.late,
      feedback: r.feedback,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      reviewerName: (r.reviewedById && names.get(r.reviewedById)) || null,
    }));
  }

  private async visibleMaterial(id: string) {
    const row = await this.repository.findMaterial(id);
    if (!row) throw notFound('Support introuvable.');
    const classIds = await this.readableClassIds();
    if (classIds && !classIds.includes(row.classId)) throw notFound('Support introuvable.');
    return row;
  }

  async material(id: string): Promise<CourseMaterialDto> {
    const [dto] = await this.materialDtos([await this.visibleMaterial(id)]);
    return dto!;
  }

  async materialFile(id: string): Promise<StoredFileContent & { fileName: string }> {
    const row = await this.visibleMaterial(id);
    const file = await this.storage.read(row.fileId);
    if (!file) throw notFound('Support introuvable.');
    return { ...file, fileName: row.fileName };
  }

  async removeMaterial(id: string): Promise<void> {
    const row = await this.visibleMaterial(id);
    if (!(await this.canDelete(row.createdById))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_AUTHOR',
        'Seul l’auteur ou la direction peut retirer ce support.',
      );
    }
    await this.repository.removeMaterial(row.id, currentUserId());
    await this.audit.log({
      action: PortalAudit.materialRemoved,
      entity: 'course_material',
      entityId: row.id,
      before: { classId: row.classId, title: row.title },
    });
  }

  private async canDelete(authorId: string | null, full?: boolean): Promise<boolean> {
    const userId = currentUserId();
    if (userId && authorId === userId) return true;
    return full ?? this.teachersAccess.hasFull(P.materialPublish);
  }

  private async materialDtos(
    rows: NonNullable<Awaited<ReturnType<PortalRepository['findMaterial']>>>[],
  ): Promise<CourseMaterialDto[]> {
    const userId = currentUserId();
    const exercises = rows.filter((r) => r.kind === 'exercise');
    const [files, users, full, ownStudent] = await Promise.all([
      this.repository.fileInfos(rows.map((r) => r.fileId)),
      this.repository.userNames(rows.map((r) => r.createdById)),
      this.teachersAccess.hasFull(P.materialPublish),
      exercises.length && userId ? this.students.ownStudentId(userId) : Promise.resolve(null),
    ]);
    // Exercices : rendu de l'étudiant connecté, et décompte des rendus pour qui les gère.
    const ownRows = ownStudent
      ? await this.repository.submissionsOf(
          exercises.map((r) => r.id),
          ownStudent,
        )
      : [];
    const ownDtos = await this.submissionDtos(ownRows);
    const mineByMaterial = new Map(ownRows.map((r, i) => [r.materialId, ownDtos[i]!]));
    const managed: typeof exercises = [];
    for (const r of exercises) if (full || (await this.canManage(r))) managed.push(r);
    const counts = await this.repository.submissionCounts(managed.map((r) => r.id));
    const headcounts = new Map<string, number>();
    for (const classId of new Set(managed.map((r) => r.classId))) {
      headcounts.set(classId, await this.students.classHeadcount(classId));
    }
    const fileMap = new Map(files.map((f) => [f.id, f]));
    const userMap = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
    const out: CourseMaterialDto[] = [];
    for (const r of rows) {
      const file = fileMap.get(r.fileId);
      out.push({
        id: r.id,
        classId: r.classId,
        className: r.academicClass.name,
        subjectId: r.subjectId,
        subjectName: r.subject?.name ?? null,
        title: r.title,
        description: r.description,
        fileName: r.fileName,
        mimeType: file?.mimeType ?? 'application/octet-stream',
        sizeBytes: file?.sizeBytes ?? 0,
        authorName: (r.createdById && userMap.get(r.createdById)) || '—',
        createdAt: r.createdAt.toISOString(),
        canDelete: await this.canDelete(r.createdById, full),
        kind: r.kind,
        dueAt: r.dueAt?.toISOString() ?? null,
        mySubmission: mineByMaterial.get(r.id) ?? null,
        submissions: managed.includes(r)
          ? { submitted: counts.get(r.id) ?? 0, total: headcounts.get(r.classId) ?? 0 }
          : null,
      });
    }
    return out;
  }
}

function invalid(path: string, message: string): ApiException {
  return new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', message, [{ path, message }]);
}

/** Date du jour à Dakar (fuseau par défaut, CLAUDE.md §1) : l'âge se compte en jours civils. */
function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Dakar' }).format(new Date());
}

import { Injectable } from '@nestjs/common';
import type { GeneratedDocument as GeneratedDocumentRow, Prisma } from '@educore/database';
import type {
  GeneratedDocumentDto,
  GeneratedDocumentListQuery,
  GeneratedDocumentStatus,
  PaginatedResult,
  PublicVerificationDto,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentUserId,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { withTenant } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { StorageService } from '../../core/storage/storage.service';
import { DocumentsAudit } from './documents.permissions';
import { DocumentsRepository } from './documents.repository';
import { DocumentsService, VERIFICATION_CODE_PATTERN } from './documents.service';

/** Restriction de lecture : `null` = tous les documents ; sinon, seulement ceux de ces étudiants. */
export type StudentRestriction = string[] | null;

const todayIso = () => new Date().toISOString().slice(0, 10);

export function documentStatus(
  row: Pick<GeneratedDocumentRow, 'revokedAt' | 'validUntil'>,
  today = todayIso(),
): GeneratedDocumentStatus {
  if (row.revokedAt) return 'revoked';
  if (row.validUntil && toIsoDate(row.validUntil) < today) return 'expired';
  return 'valid';
}

/** « Aminata NDIAYE » → « A****** N***** » : assez pour reconnaître un document, pas pour identifier quelqu'un. */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => (word.length <= 1 ? word : word[0] + '*'.repeat(Math.min(word.length - 1, 8))))
    .join(' ');
}

/**
 * Registre des documents émis (module 08) : consultation, téléchargement contrôlé (empreinte revérifiée),
 * révocation motivée, et vérification publique par code sans aucune donnée confidentielle.
 */
@Injectable()
export class DocumentRegistryService {
  constructor(
    private readonly repository: DocumentsRepository,
    private readonly documents: DocumentsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  private where(
    query: Partial<GeneratedDocumentListQuery>,
    restriction: StudentRestriction,
  ): Prisma.GeneratedDocumentWhereInput {
    const and: Prisma.GeneratedDocumentWhereInput[] = [];
    if (restriction) and.push({ studentId: { in: restriction } });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.templateKey) and.push({ templateKey: query.templateKey });
    const today = new Date(`${todayIso()}T00:00:00.000Z`);
    if (query.status === 'revoked') and.push({ revokedAt: { not: null } });
    if (query.status === 'expired') and.push({ revokedAt: null, validUntil: { lt: today } });
    if (query.status === 'valid') {
      and.push({ revokedAt: null, OR: [{ validUntil: null }, { validUntil: { gte: today } }] });
    }
    if (query.q) {
      const q = query.q.trim();
      and.push({
        OR: [
          { number: { contains: q, mode: 'insensitive' } },
          { holderName: { contains: q, mode: 'insensitive' } },
          { title: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    return { AND: and };
  }

  async list(
    query: GeneratedDocumentListQuery,
    restriction: StudentRestriction,
  ): Promise<PaginatedResult<GeneratedDocumentDto>> {
    const [rows, total] = await this.repository.listDocuments(
      this.where(query, restriction),
      orderByFrom(
        query.sort,
        ['issuedAt', 'number', 'holderName', 'title'],
        [{ issuedAt: 'desc' }],
      ),
      skipTake(query),
    );
    return paginated(await this.dtos(rows), total, query);
  }

  /** Numéro déjà attribué dans l'établissement (numéros fournis par un module, ex. attestations d'une promotion). */
  async numberTaken(number: string): Promise<boolean> {
    return (await this.repository.countByNumber(number)) > 0;
  }

  /** Document visible : hors restriction ou d'un autre établissement → 404. */
  async row(id: string, restriction: StudentRestriction): Promise<GeneratedDocumentRow> {
    const row = await this.repository.findDocument(id);
    if (!row || (restriction && (!row.studentId || !restriction.includes(row.studentId)))) {
      throw notFound('Document introuvable.');
    }
    return row;
  }

  async get(id: string, restriction: StudentRestriction): Promise<GeneratedDocumentDto> {
    const [dto] = await this.dtos([await this.row(id, restriction)]);
    return dto!;
  }

  /** Fichier PDF tel qu'émis ; l'empreinte est recontrôlée à chaque lecture. */
  async file(id: string, restriction: StudentRestriction) {
    const row = await this.row(id, restriction);
    const file = await this.storage.read(row.fileId);
    if (!file) throw notFound('Fichier introuvable.');
    if (file.sha256 !== row.sha256) {
      throw new ApiException(
        500,
        'DOCUMENT_ALTERED',
        'Le fichier ne correspond plus à l’empreinte enregistrée : contactez l’administrateur.',
      );
    }
    return { ...file, fileName: `${row.number}.pdf` };
  }

  async revoke(id: string, reason: string): Promise<GeneratedDocumentDto> {
    const row = await this.row(id, null);
    if (row.revokedAt) {
      throw new ApiException(409, 'ALREADY_REVOKED', 'Ce document est déjà révoqué.');
    }
    const updated = await this.repository.revoke(id, reason, currentUserId());
    await this.audit.log({
      action: DocumentsAudit.documentRevoked,
      entity: 'document',
      entityId: id,
      before: { number: row.number },
      after: { number: row.number, reason },
    });
    const [dto] = await this.dtos([updated]);
    return dto!;
  }

  /**
   * Vérification publique : code au mauvais format ou inconnu → 404 (même réponse, rien à deviner). La page ne
   * montre que le type, l'établissement, les dates, l'état et le nom masqué.
   */
  async verify(code: string): Promise<PublicVerificationDto> {
    const normalized = code.trim().toUpperCase();
    if (!VERIFICATION_CODE_PATTERN.test(normalized)) throw notFound('Document introuvable.');
    const institutionId = await this.repository.institutionOfCode(normalized);
    if (!institutionId) throw notFound('Document introuvable.');
    return withTenant(institutionId, async () => {
      const row = await this.repository.findByCode(normalized);
      const institution = await this.repository.institution(institutionId);
      if (!row || !institution) throw notFound('Document introuvable.');
      return {
        status: documentStatus(row),
        title: row.title,
        number: row.number,
        institutionName: institution.officialName ?? institution.name,
        institutionCity: institution.city,
        holderName: maskName(row.holderName),
        issuedAt: row.issuedAt.toISOString(),
        validUntil: row.validUntil ? toIsoDate(row.validUntil) : null,
        revokedAt: row.revokedAt?.toISOString() ?? null,
      };
    });
  }

  private async dtos(rows: GeneratedDocumentRow[]): Promise<GeneratedDocumentDto[]> {
    const users = new Map(
      (await this.repository.userNames(rows.map((r) => r.createdById))).map((u) => [
        u.id,
        `${u.firstName} ${u.lastName}`,
      ]),
    );
    return rows.map((r) => ({
      id: r.id,
      number: r.number,
      templateKey: r.templateKey,
      title: r.title,
      studentId: r.studentId,
      holderName: r.holderName,
      issuedAt: r.issuedAt.toISOString(),
      validUntil: r.validUntil ? toIsoDate(r.validUntil) : null,
      status: documentStatus(r),
      revokedAt: r.revokedAt?.toISOString() ?? null,
      revokeReason: r.revokeReason,
      issuedByName: r.createdById ? (users.get(r.createdById) ?? null) : null,
      verificationUrl: this.documents.verificationUrl(r.verificationCode),
    }));
  }
}

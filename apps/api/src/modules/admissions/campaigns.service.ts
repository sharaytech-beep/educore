import { Injectable } from '@nestjs/common';
import type { CampaignStatus, Prisma } from '@educore/database';
import {
  evaluationCriterionSchema,
  type ApplicationStatus,
  type CampaignDetail,
  type CampaignDto,
  type CampaignInput,
  type CampaignListQuery,
  type CampaignProgramsInput,
  type DocumentFormat,
  type EvaluationCriterion,
  type PaginatedResult,
  type RequiredDocumentDto,
  type RequiredDocumentInput,
  type UpdateCampaignInput,
  type UpdateRequiredDocumentInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  isUniqueViolation,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { StructureService } from '../academics/structure.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { AdmissionsAudit } from './admissions.events';
import {
  AdmissionsRepository,
  type CampaignRow,
  type RequiredDocumentRow,
} from './admissions.repository';

/** Date du jour à Dakar (AAAA-MM-JJ) : une campagne ouvre et ferme sur des jours calendaires locaux. */
export function todayIso(timeZone = 'Africa/Dakar'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

export function isCampaignOpen(
  c: { status: CampaignStatus; opensOn: Date; closesOn: Date | null },
  today = todayIso(),
): boolean {
  return (
    c.status === 'published' &&
    toIsoDate(c.opensOn) <= today &&
    (c.closesOn === null || today <= toIsoDate(c.closesOn))
  );
}

export function parseCriteria(value: Prisma.JsonValue): EvaluationCriterion[] {
  const parsed = evaluationCriterionSchema.array().safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** Transitions d'une campagne : brouillon → publiée ⇄ clôturée → archivée. */
const CAMPAIGN_TRANSITIONS: Record<CampaignStatus, CampaignStatus[]> = {
  draft: ['published', 'archived'],
  published: ['closed'],
  closed: ['published', 'archived'],
  archived: [],
};

/** Campagnes d'admission et pièces exigées (PRD §2.3, prompt 06). */
@Injectable()
export class CampaignsService {
  constructor(
    private readonly repository: AdmissionsRepository,
    private readonly structure: StructureService,
    private readonly years: AcademicYearsService,
    private readonly audit: AuditService,
  ) {}

  // ─── Campagnes ───────────────────────────────────────────────────────────────

  async list(query: CampaignListQuery): Promise<PaginatedResult<CampaignDto>> {
    const where: Prisma.AdmissionCampaignWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await this.repository.listCampaigns(
      where,
      orderByFrom(
        query.sort,
        ['title', 'opensOn', 'closesOn', 'status', 'createdAt'],
        [{ opensOn: 'desc' }],
      ),
      skipTake(query),
    );
    return paginated(rows.map(toCampaignDto), total, query);
  }

  async get(id: string): Promise<CampaignDetail> {
    const row = await this.campaign(id);
    const counts = await this.repository.countByStatus(id);
    return {
      ...toCampaignDto(row),
      countsByStatus: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Partial<
        Record<ApplicationStatus, number>
      >,
    };
  }

  async campaign(id: string): Promise<CampaignRow> {
    const row = await this.repository.findCampaign(id);
    if (!row) throw notFound('Campagne introuvable.');
    return row;
  }

  async create(input: CampaignInput): Promise<CampaignDetail> {
    await this.years.get(input.academicYearId);
    const row = await this.repository.createCampaign({
      institutionId: currentInstitutionId(),
      academicYearId: input.academicYearId,
      title: input.title,
      description: input.description ?? null,
      conditions: input.conditions ?? null,
      opensOn: fromIsoDate(input.opensOn),
      closesOn: input.closesOn ? fromIsoDate(input.closesOn) : null,
      applicationFee: BigInt(input.applicationFee),
      criteria: input.criteria as unknown as Prisma.InputJsonValue,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: AdmissionsAudit.campaignCreated,
      entity: 'admission_campaign',
      entityId: row.id,
      after: input,
    });
    return this.get(row.id);
  }

  async update(id: string, input: UpdateCampaignInput): Promise<CampaignDetail> {
    const before = await this.campaign(id);
    if (before.status === 'archived') {
      throw conflict('CAMPAIGN_ARCHIVED', 'Une campagne archivée ne se modifie plus.');
    }
    const opensOn = input.opensOn ?? toIsoDate(before.opensOn);
    const closesOn =
      input.closesOn !== undefined
        ? input.closesOn
        : before.closesOn
          ? toIsoDate(before.closesOn)
          : null;
    if (closesOn !== null && closesOn < opensOn) {
      throw conflict('INVALID_DATES', 'La clôture doit suivre l’ouverture.');
    }
    await this.repository.updateCampaign(id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.conditions !== undefined ? { conditions: input.conditions } : {}),
      ...(input.opensOn ? { opensOn: fromIsoDate(input.opensOn) } : {}),
      ...(input.closesOn !== undefined
        ? { closesOn: input.closesOn ? fromIsoDate(input.closesOn) : null }
        : {}),
      ...(input.applicationFee !== undefined
        ? { applicationFee: BigInt(input.applicationFee) }
        : {}),
      ...(input.criteria !== undefined
        ? { criteria: input.criteria as unknown as Prisma.InputJsonValue }
        : {}),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: AdmissionsAudit.campaignUpdated,
      entity: 'admission_campaign',
      entityId: id,
      before: toCampaignDto(before),
      after: input,
    });
    return this.get(id);
  }

  /** Formations ouvertes à la candidature, avec leur niveau d'entrée et le nombre de places. */
  async setPrograms(id: string, input: CampaignProgramsInput): Promise<CampaignDetail> {
    const campaign = await this.campaign(id);
    if (campaign.status === 'archived') {
      throw conflict('CAMPAIGN_ARCHIVED', 'Une campagne archivée ne se modifie plus.');
    }
    for (const p of input.programs) {
      const program = await this.structure.program(p.programId);
      if (program.archivedAt) {
        throw conflict('PROGRAM_ARCHIVED', `La formation ${program.name} est archivée.`);
      }
      if (p.levelId) {
        const level = await this.structure.level(p.levelId);
        if (level.programId !== p.programId) {
          throw conflict(
            'LEVEL_NOT_IN_PROGRAM',
            `Le niveau choisi n’appartient pas à la formation ${program.name}.`,
          );
        }
      }
    }
    const kept = new Set(input.programs.map((p) => p.programId));
    const used = await this.repository.programsWithApplications(id);
    const removed = used.filter((programId) => !kept.has(programId));
    if (removed.length > 0) {
      throw conflict(
        'PROGRAM_HAS_APPLICATIONS',
        'Une formation retirée a déjà des candidatures : elle doit rester dans la campagne.',
        { programIds: removed },
      );
    }
    await this.repository.replacePrograms(
      currentInstitutionId(),
      id,
      input.programs.map((p) => ({
        programId: p.programId,
        levelId: p.levelId ?? null,
        capacity: p.capacity ?? null,
      })),
    );
    await this.audit.log({
      action: AdmissionsAudit.campaignProgramsUpdated,
      entity: 'admission_campaign',
      entityId: id,
      before: campaign.programs.map((p) => p.programId),
      after: input.programs,
    });
    return this.get(id);
  }

  async setStatus(id: string, status: CampaignStatus): Promise<CampaignDetail> {
    const campaign = await this.campaign(id);
    if (!CAMPAIGN_TRANSITIONS[campaign.status].includes(status)) {
      throw conflict(
        'INVALID_TRANSITION',
        `Impossible de passer cette campagne de « ${campaign.status} » à « ${status} ».`,
      );
    }
    if (status === 'published' && campaign.programs.length === 0) {
      throw conflict(
        'CAMPAIGN_WITHOUT_PROGRAM',
        'Ajoutez au moins une formation avant de publier la campagne.',
      );
    }
    await this.repository.setCampaignStatus(id, status, currentUserId());
    await this.audit.log({
      action: AdmissionsAudit.campaignStatusChanged,
      entity: 'admission_campaign',
      entityId: id,
      before: { status: campaign.status },
      after: { status },
    });
    return this.get(id);
  }

  // ─── Pièces exigées ──────────────────────────────────────────────────────────

  /** Toutes les pièces, ou celles qui s'appliquent à une formation (pièces communes comprises). */
  async listDocuments(programId?: string): Promise<RequiredDocumentDto[]> {
    const rows = await this.repository.listRequiredDocuments(
      programId !== undefined ? [programId] : undefined,
    );
    return rows.map(toRequiredDocumentDto);
  }

  async createDocument(input: RequiredDocumentInput): Promise<RequiredDocumentDto> {
    if (input.programId) await this.structure.program(input.programId);
    try {
      const row = await this.repository.createRequiredDocument({
        institutionId: currentInstitutionId(),
        programId: input.programId ?? null,
        code: input.code,
        label: input.label,
        description: input.description ?? null,
        isRequired: input.isRequired,
        acceptedFormats: input.acceptedFormats,
        maxSizeMb: input.maxSizeMb,
        sortOrder: input.sortOrder ?? 0,
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AdmissionsAudit.requiredDocumentCreated,
        entity: 'required_document',
        entityId: row.id,
        after: input,
      });
      return toRequiredDocumentDto((await this.repository.findRequiredDocument(row.id))!);
    } catch (error) {
      if (isUniqueViolation(error) || String(error).includes('required_documents_code_unique')) {
        throw conflict('CODE_TAKEN', 'Ce code est déjà utilisé par une autre pièce.');
      }
      throw error;
    }
  }

  async updateDocument(
    id: string,
    input: UpdateRequiredDocumentInput,
  ): Promise<RequiredDocumentDto> {
    const before = await this.requiredDocument(id);
    try {
      await this.repository.updateRequiredDocument(id, {
        ...input,
        updatedById: currentUserId(),
      });
    } catch (error) {
      if (isUniqueViolation(error) || String(error).includes('required_documents_code_unique')) {
        throw conflict('CODE_TAKEN', 'Ce code est déjà utilisé par une autre pièce.');
      }
      throw error;
    }
    await this.audit.log({
      action: AdmissionsAudit.requiredDocumentUpdated,
      entity: 'required_document',
      entityId: id,
      before: toRequiredDocumentDto(before),
      after: input,
    });
    return toRequiredDocumentDto((await this.repository.findRequiredDocument(id))!);
  }

  /** Retire une pièce (suppression logique : les pièces déjà déposées restent attachées aux dossiers). */
  async removeDocument(id: string): Promise<void> {
    const before = await this.requiredDocument(id);
    await this.repository.updateRequiredDocument(id, {
      deletedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: AdmissionsAudit.requiredDocumentDeleted,
      entity: 'required_document',
      entityId: id,
      before: toRequiredDocumentDto(before),
    });
  }

  async requiredDocument(id: string): Promise<RequiredDocumentRow> {
    const row = await this.repository.findRequiredDocument(id);
    if (!row) throw notFound('Pièce introuvable.');
    return row;
  }
}

export function toCampaignDto(row: CampaignRow): CampaignDto {
  return {
    id: row.id,
    academicYearId: row.academicYearId,
    academicYearName: row.academicYear.name,
    title: row.title,
    description: row.description,
    conditions: row.conditions,
    opensOn: toIsoDate(row.opensOn),
    closesOn: row.closesOn ? toIsoDate(row.closesOn) : null,
    applicationFee: row.applicationFee.toString(),
    criteria: parseCriteria(row.criteria),
    status: row.status,
    isOpen: isCampaignOpen(row),
    programs: row.programs.map((p) => ({
      programId: p.programId,
      programName: p.program.name,
      levelId: p.levelId,
      levelName: p.level?.name ?? null,
      capacity: p.capacity,
    })),
    applicationCount: row._count.applications,
  };
}

export function toRequiredDocumentDto(row: RequiredDocumentRow): RequiredDocumentDto {
  return {
    id: row.id,
    programId: row.programId,
    programName: row.program?.name ?? null,
    code: row.code,
    label: row.label,
    description: row.description,
    isRequired: row.isRequired,
    acceptedFormats: row.acceptedFormats as DocumentFormat[],
    maxSizeMb: row.maxSizeMb,
    sortOrder: row.sortOrder,
  };
}

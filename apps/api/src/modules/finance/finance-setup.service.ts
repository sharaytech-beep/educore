import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  FeeCategory,
  FeeStructureDto,
  FeeStructureInput,
  FeeStructureListQuery,
  FeeTypeDto,
  FeeTypeInput,
  FinanceSettingsDto,
  FinanceSettingsInput,
  InstallmentStepDto,
  PaginatedResult,
  ThirdPartyDto,
  ThirdPartyInput,
} from '@educore/validation';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { FinanceAudit } from './finance.permissions';
import { FinanceRepository, type StructureRow } from './finance.repository';
import { structureScore, type EnrollmentFacts, type PlanStep } from './finance.rules';

export const DEFAULT_FINANCE_SETTINGS: FinanceSettingsDto = {
  discountApprovalThreshold: 100_000,
  autoInvoice: true,
  autoIssue: true,
  studentCategories: [],
  paymentTermDays: 30,
  invoiceFooter: null,
  remindersEnabled: true,
  reminderDays: [7, 30],
  receiptFooter: null,
};

/** Types de frais créés d'office pour chaque établissement (PRD §9.1). */
const SYSTEM_FEE_TYPES: { code: string; name: string; category: FeeCategory }[] = [
  { code: 'DOSSIER', name: 'Frais de dossier', category: 'application' },
  { code: 'INSCRIPTION', name: 'Frais d’inscription', category: 'registration' },
  { code: 'SCOLARITE', name: 'Frais de scolarité', category: 'tuition' },
  { code: 'EXAMEN', name: 'Frais d’examen', category: 'exam' },
  { code: 'STAGE', name: 'Frais de stage', category: 'internship' },
  { code: 'SOUTENANCE', name: 'Frais de soutenance', category: 'defense' },
  { code: 'DIPLOME', name: 'Frais de diplôme', category: 'diploma' },
];

const badRequest = (code: string, message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, code, message);

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Paramétrage financier (module 14) : réglages, types de frais, grilles tarifaires avec leurs plans d'échéances,
 * tiers payeurs. Contrat interne du module : `bestStructure` pour la facturation.
 */
@Injectable()
export class FinanceSetupService {
  constructor(
    private readonly repository: FinanceRepository,
    private readonly audit: AuditService,
  ) {}

  // ─── Réglages ───

  async settings(tx?: TenantTransactionClient): Promise<FinanceSettingsDto> {
    const row = await this.repository.settings(tx);
    if (!row) return DEFAULT_FINANCE_SETTINGS;
    return {
      discountApprovalThreshold: Number(row.discountApprovalThreshold),
      autoInvoice: row.autoInvoice,
      autoIssue: row.autoIssue,
      studentCategories: row.studentCategories,
      paymentTermDays: row.paymentTermDays,
      invoiceFooter: row.invoiceFooter,
      remindersEnabled: row.remindersEnabled,
      reminderDays: row.reminderDays,
      receiptFooter: row.receiptFooter,
    };
  }

  async updateSettings(input: FinanceSettingsInput): Promise<FinanceSettingsDto> {
    const before = await this.settings();
    await this.repository.tx(async (tx) => {
      await this.repository.saveSettings(tx, currentInstitutionId(), {
        discountApprovalThreshold: BigInt(input.discountApprovalThreshold),
        autoInvoice: input.autoInvoice,
        autoIssue: input.autoIssue,
        studentCategories: input.studentCategories,
        paymentTermDays: input.paymentTermDays,
        invoiceFooter: input.invoiceFooter ?? null,
        remindersEnabled: input.remindersEnabled,
        reminderDays: input.reminderDays,
        receiptFooter: input.receiptFooter ?? null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.settingsUpdated,
          entity: 'finance_settings',
          entityId: currentInstitutionId(),
          before,
          after: input,
        },
        tx,
      );
    });
    return this.settings();
  }

  // ─── Types de frais ───

  private async ensureFeeTypes(): Promise<void> {
    const existing = await this.repository.feeTypes();
    if (SYSTEM_FEE_TYPES.every((t) => existing.some((e) => e.code === t.code))) return;
    const institutionId = currentInstitutionId();
    await this.repository.tx((tx) =>
      this.repository.createFeeTypes(
        tx,
        SYSTEM_FEE_TYPES.map((t) => ({ ...t, institutionId, isSystem: true })),
      ),
    );
  }

  async feeTypes(): Promise<FeeTypeDto[]> {
    await this.ensureFeeTypes();
    const rows = await this.repository.feeTypes();
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category,
      isSystem: r.isSystem,
      archived: r.archivedAt !== null,
    }));
  }

  async createFeeType(input: FeeTypeInput): Promise<FeeTypeDto> {
    await this.ensureFeeTypes();
    const existing = await this.repository.feeTypes();
    if (existing.some((t) => t.name.toLowerCase() === input.name.toLowerCase())) {
      throw conflict('FEE_TYPE_EXISTS', 'Un type de frais porte déjà ce nom.');
    }
    const base =
      input.name
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 30) || 'FRAIS';
    let code = base;
    for (let n = 2; existing.some((t) => t.code === code); n += 1) code = `${base}_${n}`;
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createFeeType(tx, {
        institutionId: currentInstitutionId(),
        code,
        name: input.name,
        category: input.category,
        createdById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.feeTypeCreated,
          entity: 'fee_type',
          entityId: created.id,
          after: input,
        },
        tx,
      );
      return created;
    });
    return (await this.feeTypes()).find((t) => t.id === row.id)!;
  }

  async updateFeeType(
    id: string,
    input: FeeTypeInput & { archived?: boolean },
  ): Promise<FeeTypeDto> {
    const row = await this.repository.findFeeType(id);
    if (!row) throw notFound('Type de frais introuvable.');
    await this.repository.tx(async (tx) => {
      await this.repository.updateFeeType(tx, id, {
        name: input.name,
        category: row.isSystem ? row.category : input.category,
        archivedAt: input.archived === undefined ? undefined : input.archived ? new Date() : null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.feeTypeUpdated,
          entity: 'fee_type',
          entityId: id,
          before: { name: row.name, category: row.category, archived: row.archivedAt !== null },
          after: input,
        },
        tx,
      );
    });
    return (await this.feeTypes()).find((t) => t.id === id)!;
  }

  // ─── Grilles ───

  structureDto(r: StructureRow): FeeStructureDto {
    return {
      id: r.id,
      academicYearId: r.academicYearId,
      academicYearName: r.academicYear.name,
      name: r.name,
      programId: r.programId,
      programName: r.program?.name ?? null,
      levelId: r.levelId,
      levelName: r.level?.name ?? null,
      studentCategory: r.studentCategory,
      enrollmentTypes: r.enrollmentTypes,
      active: r.active,
      notes: r.notes,
      total: Number(r.items.reduce((s, i) => s + i.amount, 0n)),
      items: r.items.map((i) => ({
        id: i.id,
        feeTypeId: i.feeTypeId,
        feeTypeName: i.feeType.name,
        category: i.feeType.category,
        label: i.label,
        amount: Number(i.amount),
        inInstallments: i.inInstallments,
      })),
      plans: r.plans.map((p) => ({
        id: p.id,
        name: p.name,
        isDefault: p.isDefault,
        steps: p.steps as unknown as InstallmentStepDto[],
      })),
      invoiceCount: r._count.invoices,
    };
  }

  async structures(query: FeeStructureListQuery): Promise<PaginatedResult<FeeStructureDto>> {
    const where: Prisma.FeeStructureWhereInput = {
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' as const } } : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.structures(
      where,
      skip,
      take,
      orderByFrom(query.sort, ['name', 'createdAt'], [{ name: 'asc' }]),
    );
    return paginated(
      rows.map((r) => this.structureDto(r)),
      total,
      query,
    );
  }

  async structure(id: string): Promise<FeeStructureDto> {
    const row = await this.repository.findStructure(id);
    if (!row) throw notFound('Grille tarifaire introuvable.');
    return this.structureDto(row);
  }

  private async checkStructure(input: FeeStructureInput): Promise<void> {
    if (!(await this.repository.academicYear(input.academicYearId))) {
      throw notFound('Année académique introuvable.');
    }
    if (input.programId && !(await this.repository.program(input.programId))) {
      throw notFound('Formation introuvable.');
    }
    if (input.levelId) {
      const level = await this.repository.level(input.levelId);
      if (!level || level.programId !== input.programId) {
        throw badRequest('LEVEL_MISMATCH', 'Ce niveau n’appartient pas à la formation choisie.');
      }
    }
    if (input.studentCategory) {
      const { studentCategories } = await this.settings();
      if (
        !studentCategories.some((c) => c.toLowerCase() === input.studentCategory!.toLowerCase())
      ) {
        throw badRequest(
          'UNKNOWN_CATEGORY',
          'Catégorie d’étudiant inconnue : ajoutez-la d’abord dans les réglages financiers.',
        );
      }
    }
    const ids = [...new Set(input.items.map((i) => i.feeTypeId))];
    const types = await this.repository.feeTypesByIds(ids);
    if (types.length !== ids.length) throw notFound('Type de frais introuvable.');
    if (types.some((t) => t.archivedAt)) {
      throw badRequest('FEE_TYPE_ARCHIVED', 'Un type de frais archivé ne s’utilise plus.');
    }
  }

  private parts(institutionId: string, structureId: string, input: FeeStructureInput) {
    const hasDefault = input.plans.some((p) => p.isDefault);
    return {
      items: input.items.map((i, k) => ({
        institutionId,
        structureId,
        feeTypeId: i.feeTypeId,
        label: i.label,
        amount: BigInt(i.amount),
        inInstallments: i.inInstallments,
        sortOrder: k,
      })),
      plans: input.plans.map((p, k) => ({
        institutionId,
        structureId,
        name: p.name,
        isDefault: hasDefault ? p.isDefault : k === 0,
        steps: p.steps as unknown as Prisma.InputJsonValue,
        sortOrder: k,
      })),
    };
  }

  private scope(input: FeeStructureInput) {
    return {
      academicYearId: input.academicYearId,
      name: input.name,
      programId: input.programId ?? null,
      levelId: input.levelId ?? null,
      studentCategory: input.studentCategory ?? null,
      enrollmentTypes: input.enrollmentTypes,
      active: input.active,
      notes: input.notes ?? null,
    };
  }

  async createStructure(input: FeeStructureInput): Promise<FeeStructureDto> {
    await this.checkStructure(input);
    const institutionId = currentInstitutionId();
    const id = await this.repository.tx(async (tx) => {
      const row = await this.repository.createStructure(tx, {
        institutionId,
        ...this.scope(input),
        createdById: currentUserId(),
      });
      const { items, plans } = this.parts(institutionId, row.id, input);
      await this.repository.replaceStructureParts(tx, row.id, items, plans);
      await this.audit.log(
        {
          action: FinanceAudit.structureCreated,
          entity: 'fee_structure',
          entityId: row.id,
          after: input,
        },
        tx,
      );
      return row.id;
    });
    return this.structure(id);
  }

  /** Les factures déjà établies gardent leurs lignes : modifier une grille ne vaut que pour les suivantes. */
  async updateStructure(id: string, input: FeeStructureInput): Promise<FeeStructureDto> {
    const before = await this.repository.findStructure(id);
    if (!before) throw notFound('Grille tarifaire introuvable.');
    await this.checkStructure(input);
    const institutionId = currentInstitutionId();
    await this.repository.tx(async (tx) => {
      await this.repository.updateStructure(tx, id, {
        ...this.scope(input),
        updatedById: currentUserId(),
      });
      const { items, plans } = this.parts(institutionId, id, input);
      await this.repository.replaceStructureParts(tx, id, items, plans);
      await this.audit.log(
        {
          action: FinanceAudit.structureUpdated,
          entity: 'fee_structure',
          entityId: id,
          before: this.structureDto(before),
          after: input,
        },
        tx,
      );
    });
    return this.structure(id);
  }

  async removeStructure(id: string): Promise<void> {
    const row = await this.repository.findStructure(id);
    if (!row) throw notFound('Grille tarifaire introuvable.');
    await this.repository.tx(async (tx) => {
      await this.repository.updateStructure(tx, id, {
        deletedAt: new Date(),
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.structureDeleted,
          entity: 'fee_structure',
          entityId: id,
          before: { name: row.name },
        },
        tx,
      );
    });
  }

  /** Grilles applicables à une inscription, la plus pertinente d'abord (D-60). */
  async candidates(
    academicYearId: string,
    facts: EnrollmentFacts,
    tx?: TenantTransactionClient,
  ): Promise<{ row: StructureRow; score: number }[]> {
    const rows = await this.repository.activeStructures(academicYearId, tx);
    return rows
      .map((row) => ({ row, score: structureScore(row, facts) }))
      .filter((c): c is { row: StructureRow; score: number } => c.score !== null)
      .sort((a, b) => b.score - a.score || a.row.createdAt.getTime() - b.row.createdAt.getTime());
  }

  planSteps(row: StructureRow, planId?: string | null): { name: string; steps: PlanStep[] } {
    const plan = planId
      ? row.plans.find((p) => p.id === planId)
      : (row.plans.find((p) => p.isDefault) ?? row.plans[0]);
    if (!plan) throw notFound('Plan d’échéances introuvable.');
    return { name: plan.name, steps: plan.steps as unknown as PlanStep[] };
  }

  // ─── Tiers payeurs ───

  private thirdPartyDto(r: {
    id: string;
    name: string;
    kind: ThirdPartyDto['kind'];
    contactName: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    archivedAt: Date | null;
  }): ThirdPartyDto {
    return {
      id: r.id,
      name: r.name,
      kind: r.kind,
      contactName: r.contactName,
      email: r.email,
      phone: r.phone,
      address: r.address,
      archived: r.archivedAt !== null,
    };
  }

  async thirdParties(): Promise<ThirdPartyDto[]> {
    return (await this.repository.thirdParties()).map((r) => this.thirdPartyDto(r));
  }

  async createThirdParty(input: ThirdPartyInput): Promise<ThirdPartyDto> {
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createThirdParty(tx, {
        institutionId: currentInstitutionId(),
        name: input.name,
        kind: input.kind,
        contactName: input.contactName ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        address: input.address ?? null,
        createdById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.thirdPartyCreated,
          entity: 'third_party_payer',
          entityId: created.id,
          after: input,
        },
        tx,
      );
      return created;
    });
    return this.thirdPartyDto(row);
  }

  async updateThirdParty(id: string, input: ThirdPartyInput): Promise<ThirdPartyDto> {
    const before = await this.repository.findThirdParty(id);
    if (!before) throw notFound('Tiers payeur introuvable.');
    const row = await this.repository.tx(async (tx) => {
      const updated = await this.repository.updateThirdParty(tx, id, {
        name: input.name,
        kind: input.kind,
        contactName: input.contactName ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        address: input.address ?? null,
        archivedAt: input.archived === undefined ? undefined : input.archived ? new Date() : null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.thirdPartyUpdated,
          entity: 'third_party_payer',
          entityId: id,
          before: this.thirdPartyDto(before),
          after: input,
        },
        tx,
      );
      return updated;
    });
    return this.thirdPartyDto(row);
  }

  dateOf(d: Date): string {
    return iso(d);
  }
}

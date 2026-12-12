import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

export const frameworkInclude = {
  program: { select: { name: true } },
  competencies: {
    where: { deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    include: { acts: { where: { deletedAt: null }, orderBy: [{ sortOrder: 'asc' }] } },
  },
} satisfies Prisma.CompetencyFrameworkInclude;
export type FrameworkRow = Prisma.CompetencyFrameworkGetPayload<{
  include: typeof frameworkInclude;
}>;

/** Accès Prisma du module 20 (extension santé) ; établissement courant (extension + RLS). */
@Injectable()
export class ClinicalRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  // ─── Services hospitaliers ───
  units(where: Prisma.CareUnitWhereInput = {}) {
    return this.prisma.db.careUnit.findMany({
      where: { AND: [where, { deletedAt: null }] },
      include: { organization: { select: { name: true } } },
      orderBy: [{ organization: { name: 'asc' } }, { name: 'asc' }],
    });
  }
  unit(id: string) {
    return this.prisma.db.careUnit.findFirst({
      where: { id, deletedAt: null },
      include: { organization: { select: { name: true } } },
    });
  }
  createUnit(data: Prisma.CareUnitUncheckedCreateInput) {
    return this.prisma.db.careUnit.create({
      data,
      include: { organization: { select: { name: true } } },
    });
  }
  updateUnit(id: string, data: Prisma.CareUnitUncheckedUpdateInput) {
    return this.prisma.db.careUnit.update({
      where: { id },
      data,
      include: { organization: { select: { name: true } } },
    });
  }

  // ─── Plans de rotations ───
  plans(where: Prisma.RotationPlanWhereInput = {}) {
    return this.prisma.db.rotationPlan.findMany({
      where: { AND: [where, { deletedAt: null }] },
      orderBy: { createdAt: 'desc' },
    });
  }
  plan(id: string) {
    return this.prisma.db.rotationPlan.findFirst({ where: { id, deletedAt: null } });
  }
  createPlan(data: Prisma.RotationPlanUncheckedCreateInput) {
    return this.prisma.db.rotationPlan.create({ data });
  }
  updatePlan(id: string, data: Prisma.RotationPlanUncheckedUpdateInput) {
    return this.prisma.db.rotationPlan.update({ where: { id }, data });
  }

  // ─── Référentiels ───
  frameworks(where: Prisma.CompetencyFrameworkWhereInput = {}) {
    return this.prisma.db.competencyFramework.findMany({
      where: { AND: [where, { deletedAt: null }] },
      include: frameworkInclude,
      orderBy: [{ name: 'asc' }],
    });
  }
  framework(id: string) {
    return this.prisma.db.competencyFramework.findFirst({
      where: { id, deletedAt: null },
      include: frameworkInclude,
    });
  }
  /** Référentiel d'une formation et d'un niveau (le plus précis : niveau exact, sinon toute la formation). */
  async frameworkFor(programId: string, levelRank: number | null) {
    const rows = await this.prisma.db.competencyFramework.findMany({
      where: {
        deletedAt: null,
        programId,
        OR: [{ levelRank }, { levelRank: null }],
      },
      include: frameworkInclude,
      orderBy: [{ levelRank: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: 1,
    });
    return rows[0] ?? null;
  }
  async createFramework(
    tx: TenantTransactionClient,
    institutionId: string,
    data: {
      name: string;
      programId: string | null;
      levelRank: number | null;
      competencies: Array<{
        code: string;
        name: string;
        acts: Array<{ name: string; mode: string; targetCount: number }>;
      }>;
    },
  ) {
    const framework = await tx.competencyFramework.create({
      data: {
        institutionId,
        name: data.name,
        programId: data.programId,
        levelRank: data.levelRank,
      },
    });
    for (const [i, c] of data.competencies.entries()) {
      const competency = await tx.competency.create({
        data: {
          institutionId,
          frameworkId: framework.id,
          code: c.code,
          name: c.name,
          sortOrder: i,
        },
      });
      if (c.acts.length) {
        await tx.clinicalAct.createMany({
          data: c.acts.map((a, j) => ({
            institutionId,
            competencyId: competency.id,
            name: a.name,
            mode: a.mode,
            targetCount: a.targetCount,
            sortOrder: j,
          })),
        });
      }
    }
    return framework.id;
  }
  updateFramework(id: string, data: Prisma.CompetencyFrameworkUncheckedUpdateInput) {
    return this.prisma.db.competencyFramework.update({ where: { id }, data });
  }
  act(id: string) {
    return this.prisma.db.clinicalAct.findFirst({
      where: { id, deletedAt: null },
      include: { competency: { select: { frameworkId: true } } },
    });
  }

  // ─── Carnet ───
  entries(internshipId: string) {
    return this.prisma.db.logbookEntry.findMany({
      where: { internshipId, deletedAt: null },
      include: { act: { select: { name: true } } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
  }
  entry(id: string) {
    return this.prisma.db.logbookEntry.findFirst({ where: { id, deletedAt: null } });
  }
  createEntry(tx: TenantTransactionClient, data: Prisma.LogbookEntryUncheckedCreateInput) {
    return tx.logbookEntry.create({ data });
  }
  updateEntry(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.LogbookEntryUncheckedUpdateInput,
  ) {
    return tx.logbookEntry.update({ where: { id }, data });
  }
  /** Dernière évaluation de chaque compétence pour un stage (historique en ajout seul). */
  evaluations(internshipId: string) {
    return this.prisma.db.competencyEvaluation.findMany({
      where: { internshipId },
      orderBy: { createdAt: 'desc' },
    });
  }
  addEvaluation(
    tx: TenantTransactionClient,
    data: Prisma.CompetencyEvaluationUncheckedCreateInput,
  ) {
    return tx.competencyEvaluation.create({ data });
  }
}

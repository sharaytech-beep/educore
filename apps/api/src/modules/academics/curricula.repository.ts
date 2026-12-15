import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

const alive = { deletedAt: null };

export const curriculumSummaryInclude = {
  program: { select: { name: true } },
  academicYear: { select: { name: true, status: true } },
  specialization: { select: { name: true } },
  units: { where: alive, select: { credits: true } },
  _count: { select: { units: { where: alive }, subjects: { where: alive } } },
} satisfies Prisma.CurriculumInclude;

export const curriculumDetailInclude = {
  ...curriculumSummaryInclude,
  program: {
    select: {
      name: true,
      degree: {
        select: { name: true, code: true, system: true, periodKind: true, periodsPerLevel: true },
      },
      levels: { where: alive, orderBy: [{ rank: 'asc' as const }] },
    },
  },
  units: {
    where: alive,
    orderBy: [
      { periodIndex: 'asc' as const },
      { sortOrder: 'asc' as const },
      { code: 'asc' as const },
    ],
    include: {
      subjects: {
        where: alive,
        orderBy: [{ sortOrder: 'asc' as const }, { code: 'asc' as const }],
      },
    },
  },
} satisfies Prisma.CurriculumInclude;

const unitContext = {
  curriculum: {
    select: {
      id: true,
      programId: true,
      academicYear: { select: { status: true } },
      program: { select: { degree: { select: { periodsPerLevel: true } } } },
    },
  },
} satisfies Prisma.TeachingUnitInclude;

/** Maquettes pédagogiques par année : UE et matières, duplication d'une année sur l'autre. */
@Injectable()
export class CurriculaRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  async list(params: { programId?: string; academicYearId?: string; skip: number; take: number }) {
    const where: Prisma.CurriculumWhereInput = {
      ...alive,
      ...(params.programId ? { programId: params.programId } : {}),
      ...(params.academicYearId ? { academicYearId: params.academicYearId } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.curriculum.count({ where }),
      this.prisma.db.curriculum.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: params.skip,
        take: params.take,
        include: curriculumSummaryInclude,
      }),
    ]);
    return { total, rows };
  }

  find(id: string) {
    return this.prisma.db.curriculum.findFirst({
      where: { id, ...alive },
      include: curriculumDetailInclude,
    });
  }

  findExisting(programId: string, academicYearId: string, specializationId: string | null) {
    return this.prisma.db.curriculum.findFirst({
      where: { programId, academicYearId, specializationId, ...alive },
      select: { id: true },
    });
  }

  create(data: Prisma.CurriculumUncheckedCreateInput) {
    return this.prisma.db.curriculum.create({ data, select: { id: true } });
  }

  update(id: string, data: Prisma.CurriculumUncheckedUpdateInput) {
    return this.prisma.db.curriculum.update({ where: { id }, data, select: { id: true } });
  }

  countForProgram(programId: string) {
    return this.prisma.db.curriculum.count({ where: { programId, ...alive } });
  }

  async maxPeriodIndexForDegree(degreeId: string): Promise<number> {
    const result = await this.prisma.db.teachingUnit.aggregate({
      where: { ...alive, curriculum: { ...alive, program: { degreeId } } },
      _max: { periodIndex: true },
    });
    return result._max.periodIndex ?? 0;
  }

  /**
   * Copie complète d'une maquette (UE et matières, valeurs figées comprises) vers une autre année, dans une seule
   * transaction. Les identifiants sont neufs : la maquette d'origine n'est jamais touchée.
   */
  async duplicate(
    source: Prisma.CurriculumGetPayload<{ include: typeof curriculumDetailInclude }>,
    target: { academicYearId: string; institutionId: string; userId: string | null },
  ): Promise<string> {
    return this.tx(async (tx) => {
      const created = await tx.curriculum.create({
        data: {
          institutionId: target.institutionId,
          programId: source.programId,
          academicYearId: target.academicYearId,
          specializationId: source.specializationId,
          copiedFromId: source.id,
          notes: source.notes,
          createdById: target.userId,
        },
        select: { id: true },
      });
      const unitIds = new Map(source.units.map((u) => [u.id, randomUUID()]));
      if (source.units.length > 0) {
        await tx.teachingUnit.createMany({
          data: source.units.map((u) => ({
            id: unitIds.get(u.id)!,
            institutionId: target.institutionId,
            curriculumId: created.id,
            levelId: u.levelId,
            periodIndex: u.periodIndex,
            code: u.code,
            name: u.name,
            credits: u.credits,
            coefficient: u.coefficient,
            isOptional: u.isOptional,
            sortOrder: u.sortOrder,
            createdById: target.userId,
          })),
        });
      }
      const lines = source.units.flatMap((u) => u.subjects);
      if (lines.length > 0) {
        await tx.curriculumSubject.createMany({
          data: lines.map((l) => ({
            institutionId: target.institutionId,
            curriculumId: created.id,
            teachingUnitId: unitIds.get(l.teachingUnitId)!,
            subjectId: l.subjectId,
            code: l.code,
            name: l.name,
            coefficient: l.coefficient,
            credits: l.credits,
            lectureHours: l.lectureHours,
            tutorialHours: l.tutorialHours,
            practicalHours: l.practicalHours,
            otherHours: l.otherHours,
            courseTypes: l.courseTypes,
            isOptional: l.isOptional,
            sortOrder: l.sortOrder,
            createdById: target.userId,
          })),
        });
      }
      return created.id;
    });
  }

  // ─── UE ───

  findUnit(id: string) {
    return this.prisma.db.teachingUnit.findFirst({ where: { id, ...alive }, include: unitContext });
  }

  createUnit(data: Prisma.TeachingUnitUncheckedCreateInput) {
    return this.prisma.db.teachingUnit.create({ data });
  }

  updateUnit(id: string, data: Prisma.TeachingUnitUncheckedUpdateInput) {
    return this.prisma.db.teachingUnit.update({ where: { id }, data });
  }

  /** Suppression logique de l'UE et de ses matières (rien n'est effacé). */
  deleteUnit(id: string, userId: string | null) {
    const now = new Date();
    return this.tx(async (tx) => {
      await tx.curriculumSubject.updateMany({
        where: { teachingUnitId: id, ...alive },
        data: { deletedAt: now, updatedById: userId },
      });
      await tx.teachingUnit.update({
        where: { id },
        data: { deletedAt: now, updatedById: userId },
      });
    });
  }

  async nextUnitOrder(curriculumId: string, levelId: string, periodIndex: number): Promise<number> {
    const r = await this.prisma.db.teachingUnit.aggregate({
      where: { curriculumId, levelId, periodIndex, ...alive },
      _max: { sortOrder: true },
    });
    return (r._max.sortOrder ?? -1) + 1;
  }

  // ─── Matières d'une UE ───

  findLine(id: string) {
    return this.prisma.db.curriculumSubject.findFirst({
      where: { id, ...alive },
      include: { teachingUnit: { include: unitContext } },
    });
  }

  createLine(data: Prisma.CurriculumSubjectUncheckedCreateInput) {
    return this.prisma.db.curriculumSubject.create({ data });
  }

  updateLine(id: string, data: Prisma.CurriculumSubjectUncheckedUpdateInput) {
    return this.prisma.db.curriculumSubject.update({ where: { id }, data });
  }

  // ─── Intitulés d'une formation (D-102) ───

  /** UE et matières de toutes les maquettes d'une formation, avec leur niveau et la fiche du catalogue. */
  programLabelTargets(programId: string) {
    return this.prisma.db.teachingUnit.findMany({
      where: { ...alive, curriculum: { programId, deletedAt: null } },
      select: {
        id: true,
        code: true,
        name: true,
        periodIndex: true,
        sortOrder: true,
        curriculumId: true,
        level: { select: { rank: true, name: true } },
        subjects: {
          where: alive,
          select: {
            id: true,
            code: true,
            name: true,
            sortOrder: true,
            subject: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
  }

  /** Renomme UE, lignes de maquette et fiches du catalogue dans une transaction ; publie ensuite (callback). */
  applyLabels(
    changes: {
      units: { id: string; name: string; code?: string }[];
      lines: { id: string; name: string }[];
      subjects: { id: string; name: string }[];
    },
    userId: string | null,
    after: (tx: TenantTransactionClient) => Promise<void>,
  ) {
    return this.tx(async (tx) => {
      for (const u of changes.units) {
        await tx.teachingUnit.update({
          where: { id: u.id },
          data: { name: u.name, ...(u.code ? { code: u.code } : {}), updatedById: userId },
        });
      }
      for (const l of changes.lines) {
        await tx.curriculumSubject.update({
          where: { id: l.id },
          data: { name: l.name, updatedById: userId },
        });
      }
      for (const s of changes.subjects) {
        await tx.subject.update({
          where: { id: s.id },
          data: { name: s.name, updatedById: userId },
        });
      }
      await after(tx);
    });
  }

  async nextLineOrder(teachingUnitId: string): Promise<number> {
    const r = await this.prisma.db.curriculumSubject.aggregate({
      where: { teachingUnitId, ...alive },
      _max: { sortOrder: true },
    });
    return (r._max.sortOrder ?? -1) + 1;
  }
}

import { Injectable } from '@nestjs/common';
import type { CourseType, Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Order = Record<string, 'asc' | 'desc'>[];
const alive = { deletedAt: null };
const active = { deletedAt: null, archivedAt: null };

interface ListParams {
  q?: string;
  includeArchived: boolean;
  orderBy: Order;
  skip: number;
  take: number;
}

function text(q: string | undefined, fields: string[]) {
  return q
    ? { OR: fields.map((f) => ({ [f]: { contains: q, mode: 'insensitive' as const } })) }
    : {};
}

export const programInclude = {
  degree: { select: { name: true } },
  department: { select: { name: true } },
  _count: { select: { levels: { where: alive } } },
} satisfies Prisma.ProgramInclude;

export const classInclude = {
  academicYear: { select: { name: true } },
  program: { select: { name: true } },
  level: { select: { name: true } },
  specialization: { select: { name: true } },
  campus: { select: { name: true } },
} satisfies Prisma.AcademicClassInclude;

/** Diplômes, formations, niveaux, spécialités, catalogue des matières et classes (établissement courant). */
@Injectable()
export class StructureRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  // ─── Création simplifiée d'une filière (D-110) ───

  /** Diplômes, archivés compris (leurs codes restent réservés). */
  allDegrees() {
    return this.prisma.db.degree.findMany({ where: alive, orderBy: [{ createdAt: 'asc' }] });
  }

  /** Écrit une filière, ses niveaux et ses classes (dans la transaction de l'appelant). */
  async createProgramTree(
    tx: TenantTransactionClient,
    data: {
      program: Omit<Prisma.ProgramUncheckedCreateInput, 'institutionId'>;
      levels: Array<{
        code: string;
        name: string;
        rank: number;
        classes: Array<{
          academicYearId: string;
          campusId?: string | null;
          capacity?: number | null;
          code: string;
          name: string;
        }>;
      }>;
    },
    institutionId: string,
    createdById: string | null,
  ) {
    const program = await tx.program.create({
      data: { ...data.program, institutionId, createdById },
      include: programInclude,
    });
    let classes = 0;
    for (const { classes: groups, ...level } of data.levels) {
      const row = await tx.level.create({
        data: { ...level, programId: program.id, institutionId, createdById },
      });
      if (groups.length === 0) continue;
      await tx.academicClass.createMany({
        data: groups.map((c) => ({
          ...c,
          programId: program.id,
          levelId: row.id,
          institutionId,
          createdById,
        })),
      });
      classes += groups.length;
    }
    return { program, classes };
  }

  createDegreeIn(tx: TenantTransactionClient, data: Prisma.DegreeUncheckedCreateInput) {
    return tx.degree.create({ data });
  }

  /** Niveaux d'une filière avec tout ce qui s'y rattache, pour savoir lesquels peuvent être retirés (D-110). */
  levelsWithUsage(programId: string) {
    return this.prisma.db.level.findMany({
      where: { programId, ...alive },
      orderBy: { rank: 'asc' },
      include: {
        _count: {
          select: {
            teachingUnits: { where: alive },
            campaignPrograms: true,
            applications: true,
            studentEnrollments: true,
            feeStructures: { where: alive },
          },
        },
        classes: {
          where: alive,
          select: {
            id: true,
            _count: {
              select: {
                studentEnrollments: true,
                teachingAssignments: true,
                schedules: true,
                scheduleSessions: true,
                courseMaterials: true,
                rotationPlans: true,
              },
            },
          },
        },
      },
    });
  }

  /** Nouveau type d'une filière : niveaux retirés (avec leurs classes vides), repris et ajoutés, puis diplôme. */
  async applyProgramFormat(
    tx: TenantTransactionClient,
    programId: string,
    data: {
      program: Pick<Prisma.ProgramUncheckedUpdateInput, 'degreeId' | 'type'>;
      removedLevelIds: string[];
      keptLevels: Array<{ id: string; code: string; name: string; rank: number }>;
      addedLevels: Array<{ code: string; name: string; rank: number }>;
    },
    institutionId: string,
    userId: string | null,
  ): Promise<void> {
    const gone = { deletedAt: new Date(), updatedById: userId };
    if (data.removedLevelIds.length > 0) {
      await tx.academicClass.updateMany({
        where: { levelId: { in: data.removedLevelIds }, ...alive },
        data: gone,
      });
      await tx.level.updateMany({ where: { id: { in: data.removedLevelIds } }, data: gone });
    }
    for (const { id, ...level } of data.keptLevels) {
      await tx.level.update({ where: { id }, data: { ...level, updatedById: userId } });
    }
    if (data.addedLevels.length > 0) {
      await tx.level.createMany({
        data: data.addedLevels.map((level) => ({
          ...level,
          programId,
          institutionId,
          createdById: userId,
        })),
      });
    }
    await tx.program.update({
      where: { id: programId },
      data: { ...data.program, updatedById: userId },
    });
  }

  programKeys() {
    return this.prisma.db.program.findMany({ where: alive, select: { code: true, name: true } });
  }

  classCodes(academicYearId: string) {
    return this.prisma.db.academicClass
      .findMany({ where: { academicYearId, ...alive }, select: { code: true } })
      .then((rows) => rows.map((r) => r.code));
  }

  // ─── Diplômes ───

  async listDegrees(params: ListParams) {
    const where: Prisma.DegreeWhereInput = {
      ...alive,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...text(params.q, ['name', 'code', 'cycle']),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.degree.count({ where }),
      this.prisma.db.degree.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: { _count: { select: { programs: { where: alive } } } },
      }),
    ]);
    return { total, rows };
  }

  findDegree(id: string) {
    return this.prisma.db.degree.findFirst({
      where: { id, ...alive },
      include: { _count: { select: { programs: { where: alive } } } },
    });
  }

  createDegree(data: Prisma.DegreeUncheckedCreateInput) {
    return this.prisma.db.degree.create({
      data,
      include: { _count: { select: { programs: { where: alive } } } },
    });
  }

  updateDegree(id: string, data: Prisma.DegreeUncheckedUpdateInput) {
    return this.prisma.db.degree.update({
      where: { id },
      data,
      include: { _count: { select: { programs: { where: alive } } } },
    });
  }

  /** Arborescence de navigation : diplômes actifs → formations actives → niveaux. */
  tree() {
    return this.prisma.db.degree.findMany({
      where: active,
      orderBy: [{ name: 'asc' }],
      include: {
        _count: { select: { programs: { where: alive } } },
        programs: {
          where: active,
          orderBy: [{ name: 'asc' }],
          include: { ...programInclude, levels: { where: alive, orderBy: [{ rank: 'asc' }] } },
        },
      },
    });
  }

  // ─── Formations ───

  async listPrograms(params: ListParams & { degreeId?: string; departmentId?: string }) {
    const where: Prisma.ProgramWhereInput = {
      ...alive,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...(params.degreeId ? { degreeId: params.degreeId } : {}),
      ...(params.departmentId ? { departmentId: params.departmentId } : {}),
      ...text(params.q, ['name', 'code']),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.program.count({ where }),
      this.prisma.db.program.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: programInclude,
      }),
    ]);
    return { total, rows };
  }

  findProgram(id: string) {
    return this.prisma.db.program.findFirst({
      where: { id, ...alive },
      include: {
        ...programInclude,
        degree: {
          select: { id: true, name: true, system: true, periodKind: true, periodsPerLevel: true },
        },
        levels: { where: alive, orderBy: [{ rank: 'asc' }] },
        specializations: { where: alive, orderBy: [{ name: 'asc' }] },
      },
    });
  }

  createProgram(data: Prisma.ProgramUncheckedCreateInput) {
    return this.prisma.db.program.create({ data, include: programInclude });
  }

  updateProgram(id: string, data: Prisma.ProgramUncheckedUpdateInput) {
    return this.prisma.db.program.update({ where: { id }, data, include: programInclude });
  }

  // ─── Niveaux ───

  findLevel(id: string) {
    return this.prisma.db.level.findFirst({ where: { id, ...alive } });
  }

  createLevel(data: Prisma.LevelUncheckedCreateInput) {
    return this.prisma.db.level.create({ data });
  }

  updateLevel(id: string, data: Prisma.LevelUncheckedUpdateInput) {
    return this.prisma.db.level.update({ where: { id }, data });
  }

  async levelUsage(id: string): Promise<number> {
    const [units, classes] = await Promise.all([
      this.prisma.db.teachingUnit.count({ where: { levelId: id, ...alive } }),
      this.prisma.db.academicClass.count({ where: { levelId: id, ...alive } }),
    ]);
    return units + classes;
  }

  // ─── Spécialités ───

  findSpecialization(id: string) {
    return this.prisma.db.specialization.findFirst({ where: { id, ...alive } });
  }

  createSpecialization(data: Prisma.SpecializationUncheckedCreateInput) {
    return this.prisma.db.specialization.create({ data });
  }

  updateSpecialization(id: string, data: Prisma.SpecializationUncheckedUpdateInput) {
    return this.prisma.db.specialization.update({ where: { id }, data });
  }

  // ─── Catalogue des matières ───

  async listSubjects(params: ListParams & { courseType?: CourseType }) {
    const where: Prisma.SubjectWhereInput = {
      ...alive,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...(params.courseType ? { courseTypes: { has: params.courseType } } : {}),
      ...text(params.q, ['name', 'code']),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.subject.count({ where }),
      this.prisma.db.subject.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: { _count: { select: { curriculumLines: { where: alive } } } },
      }),
    ]);
    return { total, rows };
  }

  findSubject(id: string) {
    return this.prisma.db.subject.findFirst({
      where: { id, ...alive },
      include: { _count: { select: { curriculumLines: { where: alive } } } },
    });
  }

  createSubject(data: Prisma.SubjectUncheckedCreateInput) {
    return this.prisma.db.subject.create({
      data,
      include: { _count: { select: { curriculumLines: { where: alive } } } },
    });
  }

  updateSubject(id: string, data: Prisma.SubjectUncheckedUpdateInput) {
    return this.prisma.db.subject.update({
      where: { id },
      data,
      include: { _count: { select: { curriculumLines: { where: alive } } } },
    });
  }

  // ─── Classes ───

  async listClasses(
    params: ListParams & {
      academicYearId?: string;
      programId?: string;
      levelId?: string;
      campusId?: string;
    },
  ) {
    const where: Prisma.AcademicClassWhereInput = {
      ...alive,
      ...(params.includeArchived ? {} : { archivedAt: null }),
      ...(params.academicYearId ? { academicYearId: params.academicYearId } : {}),
      ...(params.programId ? { programId: params.programId } : {}),
      ...(params.levelId ? { levelId: params.levelId } : {}),
      ...(params.campusId ? { campusId: params.campusId } : {}),
      ...text(params.q, ['name', 'code']),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.academicClass.count({ where }),
      this.prisma.db.academicClass.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: classInclude,
      }),
    ]);
    return { total, rows };
  }

  findClass(id: string) {
    return this.prisma.db.academicClass.findFirst({
      where: { id, ...alive },
      include: classInclude,
    });
  }

  createClass(data: Prisma.AcademicClassUncheckedCreateInput) {
    return this.prisma.db.academicClass.create({ data, include: classInclude });
  }

  updateClass(id: string, data: Prisma.AcademicClassUncheckedUpdateInput) {
    return this.prisma.db.academicClass.update({ where: { id }, data, include: classInclude });
  }

  classNames(ids: string[]) {
    return this.prisma.db.academicClass.findMany({
      where: { id: { in: ids }, ...alive },
      select: { id: true, name: true },
    });
  }

  programNames(ids: string[]) {
    return this.prisma.db.program.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
  }

  subjectNames(ids: string[]) {
    return this.prisma.db.subject.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
  }

  // ─── Tableau de bord ───

  async counts(academicYearId: string | null) {
    const [programs, subjects, classes] = await Promise.all([
      this.prisma.db.program.count({ where: active }),
      this.prisma.db.subject.count({ where: active }),
      academicYearId
        ? this.prisma.db.academicClass.count({ where: { ...active, academicYearId } })
        : Promise.resolve(0),
    ]);
    return { programs, subjects, classes };
  }

  programsByDegree() {
    return this.prisma.db.degree.findMany({
      where: active,
      select: { id: true, name: true, _count: { select: { programs: { where: active } } } },
      orderBy: [{ name: 'asc' }],
    });
  }
}

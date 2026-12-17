import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

export const assessmentInclude = {
  gradeScale: true,
  examSession: { select: { name: true, kind: true } },
  _count: { select: { grades: true } },
} satisfies Prisma.AssessmentInclude;
export type AssessmentRow = Prisma.AssessmentGetPayload<{ include: typeof assessmentInclude }>;

export const correctionInclude = {
  grade: {
    include: {
      student: { select: { id: true, firstName: true, lastName: true, matricule: true } },
      assessment: { include: { gradeScale: true } },
    },
  },
} satisfies Prisma.GradeCorrectionInclude;
export type CorrectionRow = Prisma.GradeCorrectionGetPayload<{ include: typeof correctionInclude }>;

export const claimInclude = {
  grade: {
    include: {
      student: { select: { id: true, firstName: true, lastName: true, matricule: true } },
      assessment: true,
    },
  },
  correction: true,
} satisfies Prisma.GradeClaimInclude;
export type ClaimRow = Prisma.GradeClaimGetPayload<{ include: typeof claimInclude }>;

export const paperInclude = {
  assessment: {
    select: {
      id: true,
      title: true,
      classId: true,
      subjectId: true,
      teachingUnitId: true,
      status: true,
    },
  },
  supervisors: { select: { teacherId: true } },
} satisfies Prisma.ExamPaperInclude;
export type PaperRow = Prisma.ExamPaperGetPayload<{ include: typeof paperInclude }>;

/** Accès Prisma du module 12. */
@Injectable()
export class GradesRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  institutionTimeZone(institutionId: string) {
    return this.prisma.db.institution
      .findFirst({ where: { id: institutionId }, select: { timezone: true } })
      .then((row) => row?.timezone ?? 'Africa/Dakar');
  }

  userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve(new Map<string, string>());
    return this.prisma.db.user
      .findMany({
        where: { id: { in: unique } },
        select: { id: true, firstName: true, lastName: true },
      })
      .then((rows) => new Map(rows.map((u) => [u.id, `${u.firstName} ${u.lastName}`])));
  }

  // ─── Barèmes ───

  scales(includeArchived: boolean) {
    return this.prisma.db.gradeScale.findMany({
      where: includeArchived ? {} : { archivedAt: null },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { assessments: true } } },
    });
  }

  findScale(id: string, client: Client = this.prisma.db) {
    return client.gradeScale.findFirst({
      where: { id },
      include: { _count: { select: { assessments: true } } },
    });
  }

  createScale(tx: TenantTransactionClient, data: Prisma.GradeScaleUncheckedCreateInput) {
    return tx.gradeScale.create({ data });
  }

  updateScale(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.GradeScaleUncheckedUpdateInput,
  ) {
    return tx.gradeScale.update({ where: { id }, data });
  }

  countScales() {
    return this.prisma.db.gradeScale.count();
  }

  // ─── Évaluations ───

  listAssessments(params: {
    where: Prisma.AssessmentWhereInput;
    orderBy: Prisma.AssessmentOrderByWithRelationInput[];
    skip: number;
    take: number;
  }) {
    const where = { ...params.where, deletedAt: null };
    return Promise.all([
      this.prisma.db.assessment.count({ where }),
      this.prisma.db.assessment.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: assessmentInclude,
      }),
    ]).then(([total, rows]) => ({ total, rows }));
  }

  findAssessment(id: string, client: Client = this.prisma.db) {
    return client.assessment.findFirst({
      where: { id, deletedAt: null },
      include: assessmentInclude,
    });
  }

  assessmentsOf(where: Prisma.AssessmentWhereInput, client: Client = this.prisma.db) {
    return client.assessment.findMany({
      where: { ...where, deletedAt: null },
      include: assessmentInclude,
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
  }

  createAssessment(tx: TenantTransactionClient, data: Prisma.AssessmentUncheckedCreateInput) {
    return tx.assessment.create({ data });
  }

  updateAssessment(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.AssessmentUncheckedUpdateInput,
  ) {
    return tx.assessment.update({ where: { id }, data });
  }

  /** Passage d'un statut à un autre, sous condition du statut de départ (pas de double validation). */
  moveStatus(
    tx: TenantTransactionClient,
    id: string,
    from: Prisma.AssessmentWhereInput['status'],
    data: Prisma.AssessmentUncheckedUpdateManyInput,
  ) {
    return tx.assessment.updateMany({ where: { id, status: from, deletedAt: null }, data });
  }

  // ─── Notes ───

  gradesOf(assessmentId: string, client: Client = this.prisma.db) {
    return client.grade.findMany({
      where: { assessmentId },
      include: { corrections: { where: { status: 'pending' }, select: { id: true } } },
    });
  }

  gradesFor(assessmentIds: string[], client: Client = this.prisma.db) {
    if (assessmentIds.length === 0) return Promise.resolve([]);
    return client.grade.findMany({ where: { assessmentId: { in: assessmentIds } } });
  }

  studentGrades(studentId: string, assessmentIds: string[]) {
    return this.prisma.db.grade.findMany({
      where: { studentId, assessmentId: { in: assessmentIds } },
    });
  }

  findGrade(id: string) {
    return this.prisma.db.grade.findFirst({
      where: { id },
      include: { assessment: { include: assessmentInclude } },
    });
  }

  upsertGrade(
    tx: TenantTransactionClient,
    key: { assessmentId: string; studentId: string },
    data: {
      state: 'graded' | 'absent' | 'exempt';
      value: string | null;
      levelCode: string | null;
      comment: string | null;
    },
    institutionId: string,
    userId: string | null,
  ) {
    return tx.grade.upsert({
      where: { assessmentId_studentId: key },
      create: { ...key, ...data, institutionId, enteredById: userId },
      update: { ...data, enteredById: userId },
    });
  }

  /** Efface une note non verrouillée (saisie erronée) : elle redevient « non saisie ». */
  clearGrade(tx: TenantTransactionClient, key: { assessmentId: string; studentId: string }) {
    return tx.grade.deleteMany({ where: { ...key, lockedAt: null } });
  }

  lockGrades(tx: TenantTransactionClient, assessmentId: string, at: Date) {
    return tx.grade.updateMany({ where: { assessmentId, lockedAt: null }, data: { lockedAt: at } });
  }

  /** Application d'une correction approuvée : seule voie de modification d'une note verrouillée. */
  async applyCorrection(
    tx: TenantTransactionClient,
    gradeId: string,
    data: { state: 'graded' | 'absent' | 'exempt'; value: string | null; levelCode: string | null },
  ) {
    await tx.$executeRaw`SELECT set_config('educore.grade_correction', 'on', true)`;
    await tx.grade.update({ where: { id: gradeId }, data });
    await tx.$executeRaw`SELECT set_config('educore.grade_correction', 'off', true)`;
  }

  // ─── Corrections ───

  listCorrections(params: { where: Prisma.GradeCorrectionWhereInput; skip: number; take: number }) {
    return Promise.all([
      this.prisma.db.gradeCorrection.count({ where: params.where }),
      this.prisma.db.gradeCorrection.findMany({
        where: params.where,
        orderBy: [{ status: 'asc' }, { requestedAt: 'desc' }],
        skip: params.skip,
        take: params.take,
        include: correctionInclude,
      }),
    ]).then(([total, rows]) => ({ total, rows }));
  }

  findCorrection(id: string, client: Client = this.prisma.db) {
    return client.gradeCorrection.findFirst({ where: { id }, include: correctionInclude });
  }

  // ─── Réclamations (D-108) ───

  findGradeOf(assessmentId: string, studentId: string) {
    return this.prisma.db.grade.findUnique({
      where: { assessmentId_studentId: { assessmentId, studentId } },
    });
  }

  pendingClaim(gradeId: string) {
    return this.prisma.db.gradeClaim.findFirst({ where: { gradeId, status: 'pending' } });
  }

  createClaim(data: Prisma.GradeClaimUncheckedCreateInput) {
    return this.prisma.db.gradeClaim.create({ data });
  }

  findClaim(id: string) {
    return this.prisma.db.gradeClaim.findFirst({ where: { id }, include: claimInclude });
  }

  listClaims(params: { where: Prisma.GradeClaimWhereInput; skip: number; take: number }) {
    return Promise.all([
      this.prisma.db.gradeClaim.count({ where: params.where }),
      this.prisma.db.gradeClaim.findMany({
        where: params.where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: params.skip,
        take: params.take,
        include: claimInclude,
      }),
    ]).then(([total, rows]) => ({ total, rows }));
  }

  /** Dernière réclamation de chaque note d'un étudiant. */
  async latestClaims(studentId: string, gradeIds: string[]) {
    if (gradeIds.length === 0) return new Map<string, ClaimRow>();
    const rows = await this.prisma.db.gradeClaim.findMany({
      where: { studentId, gradeId: { in: gradeIds } },
      orderBy: { createdAt: 'desc' },
      include: claimInclude,
    });
    const map = new Map<string, ClaimRow>();
    for (const r of rows) if (!map.has(r.gradeId)) map.set(r.gradeId, r);
    return map;
  }

  /** Clôt une réclamation encore en attente ; 0 si elle l'a déjà été. */
  respondClaim(id: string, data: Prisma.GradeClaimUncheckedUpdateManyInput) {
    return this.prisma.db.gradeClaim.updateMany({ where: { id, status: 'pending' }, data });
  }

  pendingCorrection(gradeId: string, client: Client = this.prisma.db) {
    return client.gradeCorrection.findFirst({ where: { gradeId, status: 'pending' } });
  }

  createCorrection(tx: TenantTransactionClient, data: Prisma.GradeCorrectionUncheckedCreateInput) {
    return tx.gradeCorrection.create({ data });
  }

  reviewCorrection(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.GradeCorrectionUncheckedUpdateManyInput,
  ) {
    return tx.gradeCorrection.updateMany({ where: { id, status: 'pending' }, data });
  }

  // ─── Moyennes ───

  upsertAverage(
    tx: TenantTransactionClient,
    key: { studentId: string; classId: string; subjectId: string },
    data: Omit<Prisma.SubjectAverageUncheckedCreateInput, 'studentId' | 'classId' | 'subjectId'>,
  ) {
    return tx.subjectAverage.upsert({
      where: { studentId_classId_subjectId: key },
      create: { ...key, ...data },
      update: { ...data, computedAt: new Date() },
    });
  }

  averages(where: Prisma.SubjectAverageWhereInput) {
    return this.prisma.db.subjectAverage.findMany({
      where,
      include: { student: { select: { firstName: true, lastName: true, matricule: true } } },
      orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    });
  }

  upsertUnitMark(
    tx: TenantTransactionClient,
    key: { studentId: string; classId: string; teachingUnitId: string },
    data: Omit<Prisma.UnitMarkUncheckedCreateInput, 'studentId' | 'classId' | 'teachingUnitId'>,
  ) {
    return tx.unitMark.upsert({
      where: { studentId_classId_teachingUnitId: key },
      create: { ...key, ...data },
      update: { ...data, computedAt: new Date() },
    });
  }

  unitMarks(where: Prisma.UnitMarkWhereInput) {
    return this.prisma.db.unitMark.findMany({
      where,
      include: { student: { select: { firstName: true, lastName: true, matricule: true } } },
      orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    });
  }

  // ─── Sessions d'examen ───

  listExamSessions(academicYearId: string | undefined) {
    return this.prisma.db.examSession.findMany({
      where: academicYearId ? { academicYearId } : {},
      orderBy: [{ startDate: 'desc' }],
      include: {
        _count: { select: { papers: true, candidates: { where: { excludedAt: null } } } },
      },
    });
  }

  findExamSession(id: string, client: Client = this.prisma.db) {
    return client.examSession.findFirst({
      where: { id },
      include: {
        _count: { select: { papers: true, candidates: { where: { excludedAt: null } } } },
      },
    });
  }

  createExamSession(tx: TenantTransactionClient, data: Prisma.ExamSessionUncheckedCreateInput) {
    return tx.examSession.create({ data });
  }

  updateExamSession(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.ExamSessionUncheckedUpdateInput,
  ) {
    return tx.examSession.update({ where: { id }, data });
  }

  papers(examSessionId: string) {
    return this.prisma.db.examPaper.findMany({
      where: { examSessionId },
      include: paperInclude,
      orderBy: { startsAt: 'asc' },
    });
  }

  findPaper(id: string, client: Client = this.prisma.db) {
    return client.examPaper.findFirst({ where: { id }, include: paperInclude });
  }

  createPaper(tx: TenantTransactionClient, data: Prisma.ExamPaperUncheckedCreateInput) {
    return tx.examPaper.create({ data });
  }

  updatePaper(tx: TenantTransactionClient, id: string, data: Prisma.ExamPaperUncheckedUpdateInput) {
    return tx.examPaper.update({ where: { id }, data });
  }

  setSupervisors(
    tx: TenantTransactionClient,
    examPaperId: string,
    teacherIds: string[],
    institutionId: string,
  ) {
    return tx.examSupervisor.deleteMany({ where: { examPaperId } }).then(() =>
      tx.examSupervisor.createMany({
        data: teacherIds.map((teacherId) => ({ examPaperId, teacherId, institutionId })),
      }),
    );
  }

  candidates(examSessionId: string, classId?: string) {
    return this.prisma.db.examCandidate.findMany({
      where: { examSessionId, ...(classId ? { classId } : {}) },
      include: { student: { select: { matricule: true, firstName: true, lastName: true } } },
      orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    });
  }

  findCandidate(id: string) {
    return this.prisma.db.examCandidate.findFirst({ where: { id } });
  }

  addCandidates(
    tx: TenantTransactionClient,
    rows: { examSessionId: string; studentId: string; classId: string; institutionId: string }[],
  ) {
    return tx.examCandidate.createMany({ data: rows, skipDuplicates: true });
  }

  updateCandidate(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.ExamCandidateUncheckedUpdateInput,
  ) {
    return tx.examCandidate.update({ where: { id }, data });
  }
}

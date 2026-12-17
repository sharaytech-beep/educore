import { HttpStatus, Injectable } from '@nestjs/common';
import {
  GradingInputError,
  componentMarks,
  subjectAverage,
  type AssessmentMarks,
  type GradingConfig,
  type ScaleSpec,
} from '@educore/shared';
import {
  assignmentListQuerySchema,
  GRADE_CORRECTION_STATUSES,
  type AssessmentComponentsDto,
  type AssessmentDto,
  type AssessmentInput,
  type AssessmentListQuery,
  type AssessmentStatus,
  type ClassDto,
  type GradeClaimDto,
  type GradeClaimInput,
  type GradeClaimListQuery,
  type GradeCorrectionDto,
  type RespondGradeClaimInput,
  type GradeCorrectionInput,
  type GradeCorrectionListQuery,
  type GradeEntryInput,
  type GradeScaleDto,
  type GradeScaleInput,
  type GradeScaleLevel,
  type GradeSheetDto,
  type GradeState,
  type PaginatedResult,
  type ReviewGradeCorrectionInput,
  type SaveGradesInput,
  type SaveGradesResultDto,
  type StudentGradesDto,
  type StudentGradesQuery,
  type SubjectAverageDto,
  type SubjectAveragesQuery,
  type UnitMarkDto,
  type UnitMarksQuery,
  type UpdateAssessmentInput,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { CurriculaService, type ClassStructureUnit } from '../academics/curricula.service';
import { GradingRulesService } from '../academics/grading-rules.service';
import { StructureService } from '../academics/structure.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsService } from '../students/students.service';
import { AssignmentsService } from '../teachers/assignments.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { GradesAudit as A, GradesEvents as E, GradesPermissions as P } from './grades.permissions';
import {
  GradesRepository,
  type AssessmentRow,
  type ClaimRow,
  type CorrectionRow,
} from './grades.repository';

type ScaleRow = NonNullable<Awaited<ReturnType<GradesRepository['findScale']>>>;
type GradeValue = { state: GradeState; value: string | null; levelCode: string | null };
/** Cible d'une évaluation : une matière, ou une UE (évaluation d'UE, D-52). */
type Target = { classId: string; subjectId: string | null; teachingUnitId: string | null };

const inScope = (scope: Extract<Scope, { kind: 'teacher' }>, t: Target) =>
  t.teachingUnitId
    ? scope.units.some((u) => u.classId === t.classId && u.teachingUnitId === t.teachingUnitId)
    : scope.pairs.some((p) => p.classId === t.classId && p.subjectId === t.subjectId);

/** Portée de lecture des notes de l'utilisateur courant. */
type Scope =
  | { kind: 'full' }
  | {
      kind: 'teacher';
      /** Affectations (classe, matière) et UE dont il est responsable (classe, UE). */
      pairs: { classId: string; subjectId: string }[];
      units: { classId: string; teachingUnitId: string }[];
    }
  | { kind: 'student'; studentIds: string[] }
  | { kind: 'none' };

const dec = (v: Prisma.Decimal | null | undefined): string | null =>
  v === null || v === undefined ? null : v.toString();

const normMark = (v: string | number | null | undefined): string | null =>
  v === null || v === undefined
    ? null
    : v === 'ABS'
      ? 'ABS'
      : String(Math.round(Number(v) * 100) / 100);

export function scaleLevels(row: { levels: Prisma.JsonValue | null }): GradeScaleLevel[] | null {
  return Array.isArray(row.levels) ? (row.levels as unknown as GradeScaleLevel[]) : null;
}

export function scaleDto(
  row: ScaleRow | (Omit<ScaleRow, '_count'> & { _count?: undefined }),
): GradeScaleDto {
  const levels = scaleLevels(row);
  const max = dec(row.max);
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    max,
    isPercent: row.isPercent,
    levels,
    label:
      row.kind === 'numeric'
        ? row.isPercent
          ? '%'
          : `/${max}`
        : (levels ?? []).map((l) => l.code).join(', '),
    inUse: (row._count?.assessments ?? 0) > 0,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

export function scaleSpec(row: Omit<ScaleRow, '_count'>): ScaleSpec {
  return row.kind === 'numeric'
    ? { kind: 'numeric', max: row.max!.toString() }
    : { kind: 'levels', levels: scaleLevels(row) ?? [] };
}

/** Affichage d'une note (« 12,5 », « ABS », « DISP », « B »). */
export function gradeText(g: GradeValue | null): string {
  if (!g) return '—';
  if (g.state === 'absent') return 'ABS';
  if (g.state === 'exempt') return 'DISP';
  return g.levelCode ?? (g.value ?? '').replace('.', ',');
}

/**
 * Module 12 : barèmes, évaluations, grille de saisie, validation (verrouillage), corrections tracées et moyennes de
 * matière calculées par le moteur de `@educore/shared` avec la règle du module 04 (aucune formule ici).
 */
@Injectable()
export class GradesService {
  constructor(
    private readonly repository: GradesRepository,
    private readonly structure: StructureService,
    private readonly rules: GradingRulesService,
    private readonly curricula: CurriculaService,
    private readonly years: AcademicYearsService,
    private readonly students: StudentsService,
    private readonly assignments: AssignmentsService,
    private readonly access: TeachersAccess,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  // ─── Portée ───

  async scope(): Promise<Scope> {
    if (await this.access.hasFull(P.read)) return { kind: 'full' };
    if (await this.access.ownTeacherId()) return this.teacherScope();
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentIds(userId, 'results') : [];
    return own.length > 0 ? { kind: 'student', studentIds: own } : { kind: 'none' };
  }

  private scopeWhere(scope: Scope): Prisma.AssessmentWhereInput {
    switch (scope.kind) {
      case 'full':
        return {};
      case 'teacher': {
        const or: Prisma.AssessmentWhereInput[] = [
          ...scope.pairs.map((p) => ({ classId: p.classId, subjectId: p.subjectId })),
          ...scope.units.map((u) => ({ classId: u.classId, teachingUnitId: u.teachingUnitId })),
        ];
        return or.length > 0 ? { OR: or } : { id: '00000000-0000-0000-0000-000000000000' };
      }
      default:
        // Étudiant et parent : lecture par la fiche étudiant seulement (notes validées).
        return { id: '00000000-0000-0000-0000-000000000000' };
    }
  }

  /** Évaluation visible de l'utilisateur, sinon 404. */
  private async visible(id: string, scope?: Scope): Promise<AssessmentRow> {
    const row = await this.repository.findAssessment(id);
    if (!row) throw notFound('Évaluation introuvable.');
    const s = scope ?? (await this.scope());
    if (s.kind === 'full') return row;
    if (s.kind === 'teacher' && inScope(s, row)) return row;
    throw notFound('Évaluation introuvable.');
  }

  /** Enseignant affecté à la matière, ou responsable de l'UE (évaluation d'UE). */
  private canTeach(t: Target): Promise<boolean> {
    return t.teachingUnitId
      ? this.access.isUnitResponsible(t.classId, t.teachingUnitId)
      : this.access.teacherCanAccess(t.classId, t.subjectId);
  }

  /** Gestion d'une évaluation : droit complet, ou enseignant de la matière / responsable de l'UE. */
  private async assertManage(t: Target): Promise<void> {
    if (await this.access.hasFull(P.manage)) return;
    if (await this.canTeach(t)) return;
    throw new ApiException(
      HttpStatus.FORBIDDEN,
      'NOT_ASSIGNED',
      t.teachingUnitId
        ? 'Vous n’êtes pas responsable de cette UE dans cette classe.'
        : 'Vous n’êtes pas affecté à cette matière dans cette classe.',
    );
  }

  /** UE de la maquette de la classe, sinon 404. */
  async classUnit(klass: ClassDto, teachingUnitId: string): Promise<ClassStructureUnit> {
    const structure = await this.curricula.classStructure(klass);
    const unit = structure?.periods.flatMap((p) => p.units).find((u) => u.id === teachingUnitId);
    if (!unit) throw notFound('UE introuvable dans la maquette de cette classe.');
    return unit;
  }

  private async writableYear(academicYearId: string) {
    const year = await this.years.get(academicYearId);
    if (year.status === 'closed') {
      throw conflict('YEAR_CLOSED', 'L’année académique est clôturée : lecture seule.');
    }
    return year;
  }

  // ─── Barèmes ───

  async listScales(includeArchived = false): Promise<GradeScaleDto[]> {
    return (await this.repository.scales(includeArchived)).map(scaleDto);
  }

  /** Les barèmes sont communs à l'établissement : droit complet sur les évaluations (pas l'enseignant, D-48). */
  private async assertScaleManager(): Promise<void> {
    if (!(await this.access.hasFull(P.manage))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Les barèmes sont gérés par la direction des études.',
      );
    }
  }

  async createScale(input: GradeScaleInput): Promise<GradeScaleDto> {
    await this.assertScaleManager();
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createScale(tx, {
        institutionId: currentInstitutionId(),
        name: input.name,
        kind: input.kind,
        max: input.kind === 'numeric' ? (input.isPercent ? '100' : input.max!) : null,
        isPercent: input.kind === 'numeric' && input.isPercent,
        levels:
          input.kind === 'levels'
            ? (input.levels!.map((l) => ({ ...l, code: l.code.toUpperCase() })) as never)
            : undefined,
        createdById: currentUserId(),
      });
      await this.audit.log(
        { action: A.scaleCreated, entity: 'grade_scale', entityId: created.id, after: input },
        tx,
      );
      return created;
    });
    return scaleDto((await this.repository.findScale(row.id))!);
  }

  /** Un barème utilisé ne change plus que de nom ; il s'archive sans être supprimé. */
  async updateScale(
    id: string,
    input: Partial<GradeScaleInput> & { archived?: boolean },
  ): Promise<GradeScaleDto> {
    await this.assertScaleManager();
    const row = await this.repository.findScale(id);
    if (!row) throw notFound('Barème introuvable.');
    const used = row._count.assessments > 0;
    const structural =
      input.kind !== undefined ||
      input.max !== undefined ||
      input.levels !== undefined ||
      input.isPercent !== undefined;
    if (used && structural) {
      throw conflict(
        'SCALE_IN_USE',
        'Ce barème est utilisé par des évaluations : seul son nom peut changer.',
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateScale(tx, id, {
        ...(input.name ? { name: input.name } : {}),
        ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}),
        ...(structural && input.kind === 'numeric'
          ? {
              kind: 'numeric',
              max: input.isPercent ? '100' : input.max!,
              isPercent: !!input.isPercent,
              levels: undefined,
            }
          : {}),
        ...(structural && input.kind === 'levels'
          ? { kind: 'levels', max: null, isPercent: false, levels: input.levels as never }
          : {}),
      });
      await this.audit.log(
        {
          action: A.scaleUpdated,
          entity: 'grade_scale',
          entityId: id,
          before: scaleDto(row),
          after: input,
        },
        tx,
      );
    });
    return scaleDto((await this.repository.findScale(id))!);
  }

  // ─── Règle et composantes ───

  /** Règle de calcul applicable à une classe (formation et année), ou null. */
  async ruleFor(klass: { programId: string; academicYearId: string }) {
    const resolved = await this.rules.resolve({
      programId: klass.programId,
      academicYearId: klass.academicYearId,
    });
    return resolved.rule;
  }

  async components(classId: string): Promise<AssessmentComponentsDto> {
    const klass = await this.structure.getClass(classId);
    const rule = await this.ruleFor(klass);
    const structure = await this.curricula.classStructure(klass);
    return {
      ruleName: rule?.name ?? null,
      ruleVersion: rule?.version ?? null,
      components: (rule ? rule.config.assessments : []).map((c) => ({
        key: c.key,
        label: c.label,
        weight: c.weight,
        level: c.level ?? 'subject',
      })),
      units: (structure?.periods ?? []).flatMap((p) =>
        p.units.map((u) => ({ id: u.id, code: u.code, name: u.name, periodIndex: p.index })),
      ),
    };
  }

  // ─── Évaluations ───

  async list(query: AssessmentListQuery): Promise<PaginatedResult<AssessmentDto>> {
    const scope = await this.scope();
    const and: Prisma.AssessmentWhereInput[] = [this.scopeWhere(scope)];
    if (query.mine) {
      const teacherScope = scope.kind === 'teacher' ? scope : await this.teacherScope();
      and.push(this.scopeWhere(teacherScope));
    }
    const academicYearId =
      query.academicYearId ??
      (query.classId || query.examSessionId ? undefined : (await this.years.resolveActive())?.id);
    if (academicYearId) and.push({ academicYearId });
    if (query.classId) and.push({ classId: query.classId });
    if (query.subjectId) and.push({ subjectId: query.subjectId });
    if (query.teachingUnitId) and.push({ teachingUnitId: query.teachingUnitId });
    if (query.examSessionId) and.push({ examSessionId: query.examSessionId });
    if (query.status) and.push({ status: query.status });
    if (query.q) and.push({ title: { contains: query.q, mode: 'insensitive' } });
    const { total, rows } = await this.repository.listAssessments({
      where: { AND: and },
      orderBy: orderByFrom(
        query.sort,
        ['date', 'title', 'status', 'createdAt'],
        [{ date: 'desc' }, { createdAt: 'desc' }],
      ) as Prisma.AssessmentOrderByWithRelationInput[],
      ...skipTake(query),
    });
    return paginated(await this.dtos(rows), total, query);
  }

  private async teacherScope(): Promise<Scope> {
    if (!(await this.access.ownTeacherId())) return { kind: 'none' };
    const [list, units] = await Promise.all([
      this.assignments.list(assignmentListQuerySchema.parse({ pageSize: 100 })),
      this.access.ownUnits(),
    ]);
    return {
      kind: 'teacher',
      pairs: list.data.map((a) => ({ classId: a.classId, subjectId: a.subjectId })),
      units,
    };
  }

  async get(id: string): Promise<AssessmentDto> {
    const [dto] = await this.dtos([await this.visible(id)]);
    return dto!;
  }

  async create(
    input: AssessmentInput,
    examSessionId: string | null = null,
  ): Promise<AssessmentDto> {
    const klass = await this.structure.getClass(input.classId);
    const target: Target = {
      classId: klass.id,
      subjectId: input.subjectId ?? null,
      teachingUnitId: input.teachingUnitId ?? null,
    };
    await this.assertManage(target);
    await this.checkAssessment(klass, { ...input, ...target });
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createAssessment(tx, {
        institutionId: currentInstitutionId(),
        academicYearId: klass.academicYearId,
        academicPeriodId: input.academicPeriodId ?? null,
        classId: klass.id,
        subjectId: target.subjectId,
        teachingUnitId: target.teachingUnitId,
        examSessionId,
        title: input.title,
        type: input.type,
        component: input.component,
        gradeScaleId: input.gradeScaleId,
        coefficient: input.coefficient,
        date: input.date ? fromIsoDate(input.date) : null,
        notes: input.notes ?? null,
        createdById: currentUserId(),
      });
      await this.audit.log(
        { action: A.assessmentCreated, entity: 'assessment', entityId: created.id, after: input },
        tx,
      );
      return created;
    });
    return this.get(row.id);
  }

  /**
   * Contrôles communs : année ouverte, matière (ou UE de la maquette de la classe), composante de la règle du bon
   * niveau (matière / UE), barème actif, période.
   */
  private async checkAssessment(
    klass: ClassDto,
    input: Omit<Partial<AssessmentInput>, 'subjectId' | 'teachingUnitId'> & Target,
  ): Promise<void> {
    const year = await this.writableYear(klass.academicYearId);
    if (input.academicPeriodId && !year.periods.some((p) => p.id === input.academicPeriodId)) {
      throw notFound('Période introuvable dans l’année de la classe.');
    }
    if (input.teachingUnitId) await this.classUnit(klass, input.teachingUnitId);
    else await this.structure.getSubject(input.subjectId!);
    if (input.component !== undefined) {
      const rule = await this.ruleFor(klass);
      if (!rule) {
        throw conflict(
          'NO_GRADING_RULE',
          'Aucune règle de calcul ne s’applique à cette formation : créez-la d’abord (Académique → Règles de calcul).',
        );
      }
      const level = input.teachingUnitId ? 'unit' : 'subject';
      const allowed = rule.config.assessments.filter((c) => (c.level ?? 'subject') === level);
      if (!allowed.some((c) => c.key === input.component)) {
        throw conflict(
          'UNKNOWN_COMPONENT',
          allowed.length === 0
            ? level === 'unit'
              ? `La règle « ${rule.name} » n’a pas de composante d’UE : créez l’évaluation sur une matière.`
              : `La règle « ${rule.name} » n’a que des composantes d’UE : créez l’évaluation sur l’UE.`
            : `Composante inconnue pour ${level === 'unit' ? 'une UE' : 'une matière'} (règle « ${rule.name} ») : ${allowed.map((c) => c.label).join(', ')}.`,
        );
      }
    }
    if (input.gradeScaleId) {
      const scale = await this.repository.findScale(input.gradeScaleId);
      if (!scale) throw notFound('Barème introuvable.');
      if (scale.archivedAt) throw conflict('SCALE_ARCHIVED', 'Ce barème est archivé.');
    }
  }

  async update(id: string, input: UpdateAssessmentInput): Promise<AssessmentDto> {
    const row = await this.visible(id);
    await this.assertManage(row);
    if (row.status === 'validated' || row.status === 'closed') {
      throw conflict('ASSESSMENT_CLOSED', 'Évaluation close ou validée : elle ne se modifie plus.');
    }
    if (input.gradeScaleId && input.gradeScaleId !== row.gradeScaleId && row._count.grades > 0) {
      throw conflict('HAS_GRADES', 'Des notes sont saisies : le barème ne peut plus changer.');
    }
    const klass = await this.structure.getClass(row.classId);
    await this.checkAssessment(klass, {
      ...input,
      classId: row.classId,
      subjectId: row.subjectId,
      teachingUnitId: row.teachingUnitId,
    });
    await this.repository.tx(async (tx) => {
      await this.repository.updateAssessment(tx, id, {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.component !== undefined ? { component: input.component } : {}),
        ...(input.gradeScaleId !== undefined ? { gradeScaleId: input.gradeScaleId } : {}),
        ...(input.coefficient !== undefined ? { coefficient: input.coefficient } : {}),
        ...(input.academicPeriodId !== undefined
          ? { academicPeriodId: input.academicPeriodId }
          : {}),
        ...(input.date !== undefined ? { date: input.date ? fromIsoDate(input.date) : null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedById: currentUserId(),
      });
      await this.audit.log(
        { action: A.assessmentUpdated, entity: 'assessment', entityId: id, after: input },
        tx,
      );
    });
    return this.get(id);
  }

  /** Suppression (logique) d'un brouillon sans note. */
  async remove(id: string): Promise<void> {
    const row = await this.visible(id);
    await this.assertManage(row);
    if (row.status !== 'draft' || row._count.grades > 0 || row.examSessionId) {
      throw conflict(
        'ASSESSMENT_NOT_DRAFT',
        'Seul un brouillon sans note (hors session d’examen) peut être supprimé.',
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateAssessment(tx, id, { deletedAt: new Date() });
      await this.audit.log({ action: A.assessmentDeleted, entity: 'assessment', entityId: id }, tx);
    });
  }

  /** Brouillon → saisie ouverte → saisie close (→ réouverture) ; la validation est à part. */
  async transition(id: string, to: 'open' | 'closed'): Promise<AssessmentDto> {
    const row = await this.visible(id);
    await this.assertManage(row);
    await this.writableYear(row.academicYearId);
    const from: AssessmentStatus[] = to === 'open' ? ['draft', 'closed'] : ['open'];
    if (!from.includes(row.status)) {
      throw conflict(
        'INVALID_STATUS',
        to === 'open'
          ? 'Seule une évaluation en brouillon ou close peut être ouverte à la saisie.'
          : 'Seule une évaluation ouverte peut être close.',
      );
    }
    await this.repository.tx(async (tx) => {
      const moved = await this.repository.moveStatus(
        tx,
        id,
        { in: from },
        {
          status: to,
          ...(to === 'open' ? { openedAt: new Date(), closedAt: null } : { closedAt: new Date() }),
          updatedById: currentUserId(),
        },
      );
      if (moved.count === 0) throw conflict('INVALID_STATUS', 'Le statut a changé entre-temps.');
      await this.audit.log(
        {
          action: A.assessmentStatus,
          entity: 'assessment',
          entityId: id,
          before: { status: row.status },
          after: { status: to },
        },
        tx,
      );
    });
    return this.get(id);
  }

  /** Validation par le responsable : verrouille toutes les notes et recalcule les moyennes de la matière. */
  async validate(id: string): Promise<AssessmentDto> {
    const row = await this.visible(id);
    await this.writableYear(row.academicYearId);
    if (row.status !== 'closed') {
      throw conflict(
        'INVALID_STATUS',
        'Close d’abord la saisie : seule une évaluation close se valide.',
      );
    }
    const now = new Date();
    await this.repository.tx(async (tx) => {
      const moved = await this.repository.moveStatus(tx, id, 'closed', {
        status: 'validated',
        validatedAt: now,
        validatedById: currentUserId(),
      });
      if (moved.count === 0) throw conflict('INVALID_STATUS', 'Le statut a changé entre-temps.');
      const locked = await this.repository.lockGrades(tx, id, now);
      await this.audit.log(
        {
          action: A.assessmentValidated,
          entity: 'assessment',
          entityId: id,
          after: { lockedGrades: locked.count },
        },
        tx,
      );
      await this.events.publish(tx, E.assessmentValidated, {
        assessmentId: id,
        classId: row.classId,
        subjectId: row.subjectId,
        teachingUnitId: row.teachingUnitId,
        academicYearId: row.academicYearId,
      });
    });
    await this.recomputeTarget(row);
    return this.get(id);
  }

  // ─── Grille de saisie ───

  async sheet(id: string): Promise<GradeSheetDto> {
    const scope = await this.scope();
    const row = await this.visible(id, scope);
    const [dto] = await this.dtos([row]);
    const [roster, grades] = await Promise.all([
      this.students.classRoster(row.classId),
      this.repository.gradesOf(id),
    ]);
    const byStudent = new Map(grades.map((g) => [g.studentId, g]));
    const ctx = await this.abilities(row);
    const numeric = grades
      .filter((g) => g.state === 'graded' && g.value !== null)
      .map((g) => Number(g.value!.toString()));
    const fmt = (n: number) => String(Math.round(n * 100) / 100);
    return {
      assessment: dto!,
      students: roster.map((s) => {
        const g = byStudent.get(s.id);
        return {
          studentId: s.id,
          matricule: s.matricule,
          firstName: s.firstName,
          lastName: s.lastName,
          hasPhoto: s.hasPhoto,
          gradeId: g?.id ?? null,
          state: g?.state ?? null,
          value: dec(g?.value),
          levelCode: g?.levelCode ?? null,
          comment: g?.comment ?? null,
          locked: !!g?.lockedAt,
          pendingCorrection: (g?.corrections.length ?? 0) > 0,
        };
      }),
      ...ctx,
      stats: {
        count: numeric.length,
        mean: numeric.length ? fmt(numeric.reduce((a, b) => a + b, 0) / numeric.length) : null,
        min: numeric.length ? fmt(Math.min(...numeric)) : null,
        max: numeric.length ? fmt(Math.max(...numeric)) : null,
      },
    };
  }

  private async abilities(row: AssessmentRow) {
    const perms = currentContext().permissions;
    const assigned = await this.canTeach(row);
    return {
      canEnter: row.status === 'open' && assigned && !!perms?.has(P.enter),
      canValidate: row.status === 'closed' && !!perms?.has(P.validate),
      canRequestCorrection:
        row.status === 'validated' &&
        !!perms?.has(P.request) &&
        (assigned || (await this.access.hasFull(P.request))),
    };
  }

  /** Contrôle d'une valeur selon le barème ; renvoie la note normalisée ou un message d'erreur. */
  checkValue(scale: Omit<ScaleRow, '_count'>, input: GradeValue): GradeValue | string {
    if (input.state !== 'graded') return { state: input.state, value: null, levelCode: null };
    if (scale.kind === 'numeric') {
      if (input.value === null || input.value === undefined) return 'Note manquante.';
      if (Number(input.value) > Number(scale.max!.toString())) {
        return `La note dépasse le barème (${scale.isPercent ? '100 %' : `/${scale.max!.toString()}`}).`;
      }
      return { state: 'graded', value: input.value, levelCode: null };
    }
    const code = (input.levelCode ?? '').toUpperCase();
    const levels = scaleLevels(scale) ?? [];
    if (!levels.some((l) => l.code === code)) {
      return `Niveau inconnu (${levels.map((l) => l.code).join(', ')}).`;
    }
    return { state: 'graded', value: null, levelCode: code };
  }

  /** Sauvegarde d'une ou plusieurs cellules (sauvegarde automatique de la grille). */
  async saveGrades(id: string, input: SaveGradesInput): Promise<SaveGradesResultDto> {
    const row = await this.assertEnter(id);
    const roster = new Set((await this.students.classRoster(row.classId)).map((s) => s.id));
    const existing = new Map((await this.repository.gradesOf(id)).map((g) => [g.studentId, g]));
    const errors: { studentId: string; message: string }[] = [];
    const valid: { entry: GradeEntryInput; value: GradeValue | null }[] = [];
    for (const entry of input.entries) {
      if (!roster.has(entry.studentId)) {
        errors.push({ studentId: entry.studentId, message: 'Étudiant absent de la classe.' });
        continue;
      }
      if (existing.get(entry.studentId)?.lockedAt) {
        errors.push({ studentId: entry.studentId, message: 'Note verrouillée.' });
        continue;
      }
      if (entry.clear) {
        valid.push({ entry, value: null });
        continue;
      }
      const checked = this.checkValue(row.gradeScale, {
        state: entry.state,
        value: entry.value ?? null,
        levelCode: entry.levelCode ?? null,
      });
      if (typeof checked === 'string')
        errors.push({ studentId: entry.studentId, message: checked });
      else valid.push({ entry, value: checked });
    }
    if (valid.length > 0) {
      const institutionId = currentInstitutionId();
      const userId = currentUserId();
      await this.repository.tx(async (tx) => {
        for (const { entry, value } of valid) {
          const key = { assessmentId: id, studentId: entry.studentId };
          if (value === null) await this.repository.clearGrade(tx, key);
          else {
            await this.repository.upsertGrade(
              tx,
              key,
              { ...value, comment: entry.comment ?? null },
              institutionId,
              userId,
            );
          }
        }
        await this.audit.log(
          {
            action: A.gradesSaved,
            entity: 'assessment',
            entityId: id,
            after: {
              entries: valid.map(({ entry, value }) => ({
                studentId: entry.studentId,
                grade: value ? gradeText(value) : null,
              })),
            },
          },
          tx,
        );
      });
    }
    return { saved: valid.length, errors, sheet: await this.sheet(id) };
  }

  /** Saisie : évaluation ouverte, et seul l'enseignant affecté saisit (même un rôle en droit complet). */
  async assertEnter(id: string): Promise<AssessmentRow> {
    const row = await this.visible(id);
    if (!(await this.canTeach(row))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_ASSIGNED',
        row.teachingUnitId
          ? 'Seul le responsable de l’UE saisit les notes d’une évaluation d’UE.'
          : 'Seul l’enseignant affecté à cette matière saisit les notes.',
      );
    }
    if (row.status !== 'open') {
      throw conflict(
        row.status === 'validated' ? 'GRADES_LOCKED' : 'ENTRY_CLOSED',
        row.status === 'validated'
          ? 'Notes validées et verrouillées : passez par une demande de correction.'
          : 'La saisie n’est pas ouverte pour cette évaluation.',
      );
    }
    return row;
  }

  // ─── Corrections ───

  async listCorrections(
    query: GradeCorrectionListQuery,
  ): Promise<PaginatedResult<GradeCorrectionDto>> {
    const where: Prisma.GradeCorrectionWhereInput = {};
    if (!(await this.access.hasFull(P.approve))) {
      const userId = currentUserId();
      where.requestedById = userId ?? '00000000-0000-0000-0000-000000000000';
    }
    if (query.status && (GRADE_CORRECTION_STATUSES as readonly string[]).includes(query.status)) {
      where.status = query.status;
    }
    if (query.assessmentId) where.grade = { assessmentId: query.assessmentId };
    const { total, rows } = await this.repository.listCorrections({ where, ...skipTake(query) });
    return paginated(await this.correctionDtos(rows), total, query);
  }

  async requestCorrection(input: GradeCorrectionInput): Promise<GradeCorrectionDto> {
    const grade = await this.repository.findGrade(input.gradeId);
    if (!grade) throw notFound('Note introuvable.');
    const row = await this.visible(grade.assessmentId);
    if (!(await this.access.hasFull(P.request)) && !(await this.canTeach(row))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_ASSIGNED',
        'Seul l’enseignant de la matière ou la direction des études demande une correction.',
      );
    }
    if (!grade.lockedAt) {
      throw conflict(
        'GRADE_NOT_LOCKED',
        'Cette note n’est pas verrouillée : modifiez-la dans la grille.',
      );
    }
    if (await this.repository.pendingCorrection(grade.id)) {
      throw conflict(
        'CORRECTION_PENDING',
        'Une demande de correction est déjà en attente pour cette note.',
      );
    }
    const checked = this.checkValue(row.gradeScale, {
      state: input.state,
      value: input.value ?? null,
      levelCode: input.levelCode ?? null,
    });
    if (typeof checked === 'string') {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'INVALID_GRADE', checked);
    }
    if (
      checked.state === grade.state &&
      checked.levelCode === grade.levelCode &&
      (checked.value === null
        ? grade.value === null
        : grade.value !== null && Number(checked.value) === Number(grade.value.toString()))
    ) {
      throw conflict('SAME_GRADE', 'La nouvelle note est identique à l’ancienne.');
    }
    const created = await this.repository.tx(async (tx) => {
      const c = await this.repository.createCorrection(tx, {
        institutionId: currentInstitutionId(),
        gradeId: grade.id,
        oldState: grade.state,
        oldValue: grade.value,
        oldLevelCode: grade.levelCode,
        newState: checked.state,
        newValue: checked.value,
        newLevelCode: checked.levelCode,
        reason: input.reason,
        requestedById: currentUserId()!,
      });
      await this.audit.log(
        {
          action: A.correctionRequested,
          entity: 'grade_correction',
          entityId: c.id,
          before: {
            grade: gradeText({
              state: grade.state,
              value: dec(grade.value),
              levelCode: grade.levelCode,
            }),
          },
          after: { grade: gradeText(checked), reason: input.reason },
        },
        tx,
      );
      return c;
    });
    return (await this.correctionDtos([(await this.repository.findCorrection(created.id))!]))[0]!;
  }

  /** Approbation (applique la nouvelle note, tracée) ou refus motivé. */
  async reviewCorrection(
    id: string,
    input: ReviewGradeCorrectionInput,
  ): Promise<GradeCorrectionDto> {
    const c = await this.repository.findCorrection(id);
    if (!c) throw notFound('Demande de correction introuvable.');
    if (c.status !== 'pending')
      throw conflict('CORRECTION_CLOSED', 'Cette demande a déjà été examinée.');
    const assessment = c.grade.assessment;
    await this.writableYear(assessment.academicYearId);
    if (c.requestedById === currentUserId() && input.status === 'approved') {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'SELF_APPROVAL',
        'Une demande ne peut pas être approuvée par son auteur.',
      );
    }
    await this.repository.tx(async (tx) => {
      const done = await this.repository.reviewCorrection(tx, id, {
        status: input.status,
        reviewedById: currentUserId(),
        reviewedAt: new Date(),
        reviewNote: input.note ?? null,
      });
      if (done.count === 0)
        throw conflict('CORRECTION_CLOSED', 'Cette demande a déjà été examinée.');
      if (input.status === 'approved') {
        await this.repository.applyCorrection(tx, c.gradeId, {
          state: c.newState,
          value: dec(c.newValue),
          levelCode: c.newLevelCode,
        });
        await this.events.publish(tx, E.correctionApproved, {
          correctionId: id,
          gradeId: c.gradeId,
          studentId: c.grade.studentId,
          assessmentId: assessment.id,
        });
      }
      await this.audit.log(
        {
          action: input.status === 'approved' ? A.correctionApproved : A.correctionRejected,
          entity: 'grade_correction',
          entityId: id,
          before: {
            grade: gradeText({
              state: c.oldState,
              value: dec(c.oldValue),
              levelCode: c.oldLevelCode,
            }),
          },
          after: {
            grade: gradeText({
              state: c.newState,
              value: dec(c.newValue),
              levelCode: c.newLevelCode,
            }),
            note: input.note ?? null,
          },
        },
        tx,
      );
    });
    if (input.status === 'approved') await this.recomputeTarget(assessment);
    return (await this.correctionDtos([(await this.repository.findCorrection(id))!]))[0]!;
  }

  // ─── Réclamations des étudiants (D-108) ───

  /** L'étudiant réclame sur sa note d'une évaluation validée ; l'enseignant de la matière est prévenu. */
  async createClaim(input: GradeClaimInput): Promise<GradeClaimDto> {
    const userId = currentUserId();
    const studentId = userId ? await this.students.ownStudentId(userId) : null;
    if (!studentId) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_STUDENT',
        'Seul l’étudiant concerné peut réclamer sur sa note.',
      );
    }
    const assessment = await this.repository.findAssessment(input.assessmentId);
    const grade = assessment ? await this.repository.findGradeOf(assessment.id, studentId) : null;
    if (!assessment || !grade) throw notFound('Note introuvable.');
    if (assessment.status !== 'validated' || !grade.lockedAt) {
      throw conflict(
        'GRADE_NOT_VALIDATED',
        'Vous ne pouvez réclamer que sur une note validée et publiée.',
      );
    }
    if (await this.repository.pendingClaim(grade.id)) {
      throw conflict('CLAIM_PENDING', 'Une réclamation est déjà en attente sur cette note.');
    }
    const row = await this.repository.createClaim({
      institutionId: currentInstitutionId(),
      gradeId: grade.id,
      studentId,
      reason: input.reason,
      createdById: userId,
    });
    await this.audit.log({
      action: A.claimCreated,
      entity: 'grade_claim',
      entityId: row.id,
      after: { assessmentId: assessment.id, studentId, reason: input.reason },
    });
    await this.repository.tx((tx) =>
      this.events.publish(tx, E.claimSubmitted, {
        claimId: row.id,
        studentId,
        classId: assessment.classId,
        subjectId: assessment.subjectId,
        teachingUnitId: assessment.teachingUnitId,
        title: assessment.title,
      }),
    );
    return this.claim(row.id);
  }

  /** Portée des réclamations : la direction voit tout, l'enseignant celles de ses matières, l'étudiant les siennes. */
  private async claimWhere(): Promise<Prisma.GradeClaimWhereInput> {
    if (await this.access.hasFull(P.request)) return {};
    const scope = await this.scope();
    if (scope.kind === 'full') return {};
    if (scope.kind === 'teacher') return { grade: { assessment: this.scopeWhere(scope) } };
    if (scope.kind === 'student') return { studentId: { in: scope.studentIds } };
    return { id: '00000000-0000-0000-0000-000000000000' };
  }

  async listClaims(query: GradeClaimListQuery): Promise<PaginatedResult<GradeClaimDto>> {
    const and: Prisma.GradeClaimWhereInput[] = [await this.claimWhere()];
    if (query.status) and.push({ status: query.status });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.q) {
      const q = query.q.trim();
      and.push({
        OR: [
          { reason: { contains: q, mode: 'insensitive' } },
          { student: { lastName: { contains: q, mode: 'insensitive' } } },
          { student: { matricule: { contains: q, mode: 'insensitive' } } },
          { grade: { assessment: { title: { contains: q, mode: 'insensitive' } } } },
        ],
      });
    }
    const { total, rows } = await this.repository.listClaims({
      where: { AND: and },
      ...skipTake(query),
    });
    return paginated(await this.claimDtos(rows), total, query);
  }

  async claim(id: string): Promise<GradeClaimDto> {
    const row = await this.repository.findClaim(id);
    if (!row) throw notFound('Réclamation introuvable.');
    const where = await this.claimWhere();
    const visible =
      Object.keys(where).length === 0 ||
      (await this.repository.listClaims({ where: { AND: [where, { id }] }, skip: 0, take: 1 }))
        .total === 1;
    if (!visible) throw notFound('Réclamation introuvable.');
    return (await this.claimDtos([row]))[0]!;
  }

  /**
   * Réponse de l'enseignant de la matière (ou de la direction). Non fondée : la réponse est envoyée à l'étudiant.
   * Fondée : une demande de correction est créée avec la note proposée ; la direction des études l'approuve ou la
   * refuse par le circuit des corrections (la note ne change qu'à l'approbation).
   */
  async respondClaim(id: string, input: RespondGradeClaimInput): Promise<GradeClaimDto> {
    const row = await this.repository.findClaim(id);
    if (!row) throw notFound('Réclamation introuvable.');
    const assessment = row.grade.assessment;
    if (!(await this.access.hasFull(P.request)) && !(await this.canTeach(assessment))) {
      throw notFound('Réclamation introuvable.');
    }
    if (row.status !== 'pending') {
      throw conflict('CLAIM_CLOSED', 'Cette réclamation a déjà reçu une réponse.');
    }
    let correctionId: string | null = null;
    if (input.decision === 'founded') {
      const correction = await this.requestCorrection({
        gradeId: row.gradeId,
        state: input.state!,
        value: input.value ?? null,
        levelCode: input.levelCode ?? null,
        reason: `Réclamation de l’étudiant fondée : ${input.response}`.slice(0, 500),
      });
      correctionId = correction.id;
    }
    const done = await this.repository.respondClaim(id, {
      status: input.decision,
      response: input.response,
      respondedById: currentUserId(),
      respondedAt: new Date(),
      correctionId,
    });
    if (done.count === 0) {
      throw conflict('CLAIM_CLOSED', 'Cette réclamation a déjà reçu une réponse.');
    }
    await this.audit.log({
      action: A.claimAnswered,
      entity: 'grade_claim',
      entityId: id,
      after: { decision: input.decision, response: input.response, correctionId },
    });
    await this.repository.tx((tx) =>
      this.events.publish(tx, E.claimAnswered, {
        claimId: id,
        studentId: row.studentId,
        title: assessment.title,
        decision: input.decision,
      }),
    );
    return this.claim(id);
  }

  private async claimDtos(rows: ClaimRow[]): Promise<GradeClaimDto[]> {
    if (rows.length === 0) return [];
    const users = await this.repository.userNames(rows.map((r) => r.respondedById));
    const subjects = await this.structure.subjectNames([
      ...new Set(
        rows.flatMap((r) => (r.grade.assessment.subjectId ? [r.grade.assessment.subjectId] : [])),
      ),
    ]);
    const unitNames = await this.unitNames(rows.map((r) => r.grade.assessment));
    const classNames = new Map<string, string>();
    for (const cid of new Set(rows.map((r) => r.grade.assessment.classId))) {
      classNames.set(cid, (await this.structure.getClass(cid).catch(() => null))?.name ?? '');
    }
    const full = await this.access.hasFull(P.request);
    const out: GradeClaimDto[] = [];
    for (const r of rows) {
      const a = r.grade.assessment;
      out.push({
        id: r.id,
        assessmentId: a.id,
        assessmentTitle: a.title,
        className: classNames.get(a.classId) ?? '',
        subjectName: a.teachingUnitId
          ? (unitNames.get(`${a.classId}:${a.teachingUnitId}`) ?? 'UE')
          : (subjects.get(a.subjectId!) ?? ''),
        studentId: r.studentId,
        studentName: `${r.grade.student.lastName} ${r.grade.student.firstName}`,
        matricule: r.grade.student.matricule,
        grade: gradeText({
          state: r.grade.state,
          value: dec(r.grade.value),
          levelCode: r.grade.levelCode,
        }),
        reason: r.reason,
        status: r.status,
        response: r.response,
        respondedByName: r.respondedById ? (users.get(r.respondedById) ?? null) : null,
        respondedAt: r.respondedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        correction: r.correction
          ? {
              status: r.correction.status,
              newGrade: gradeText({
                state: r.correction.newState,
                value: dec(r.correction.newValue),
                levelCode: r.correction.newLevelCode,
              }),
            }
          : null,
        canRespond: r.status === 'pending' && (full || (await this.canTeach(a))),
      });
    }
    return out;
  }

  // ─── Moyennes ───

  /**
   * Recalcule les moyennes de matière d'une classe à partir des évaluations validées, avec la règle applicable
   * (version enregistrée avec le résultat). Sans règle, rien n'est calculé.
   */
  async recompute(classId: string, subjectId: string): Promise<number> {
    const klass = await this.structure.getClass(classId);
    const rule = await this.ruleFor(klass);
    if (!rule) return 0;
    const config = rule.config as GradingConfig;
    const [roster, subject] = await Promise.all([
      this.students.classRoster(classId),
      this.structure.getSubject(subjectId),
    ]);
    const assessments = await this.repository.assessmentsOf({
      classId,
      subjectId,
      academicYearId: klass.academicYearId,
      status: 'validated',
    });
    if (assessments.length === 0) return 0;
    const grades = await this.repository.gradesFor(assessments.map((a) => a.id));
    const byKey = new Map(grades.map((g) => [`${g.assessmentId}:${g.studentId}`, g]));
    const studentIds = new Set([...roster.map((s) => s.id), ...grades.map((g) => g.studentId)]);
    const institutionId = currentInstitutionId();
    const results: { studentId: string; data: Parameters<GradesRepository['upsertAverage']>[2] }[] =
      [];
    for (const studentId of studentIds) {
      const marks: AssessmentMarks[] = assessments.map((a) => {
        const g = byKey.get(`${a.id}:${studentId}`);
        return {
          component: a.component,
          coefficient: a.coefficient.toString(),
          scale: scaleSpec(a.gradeScale),
          retake: a.examSession?.kind === 'retake',
          grade: g
            ? { state: g.state, value: g.value?.toString() ?? null, levelCode: g.levelCode }
            : undefined,
        };
      });
      try {
        const computed = subjectAverage(
          config,
          { id: subject.id, label: subject.name, coefficient: 1, credits: 0 },
          marks,
        );
        results.push({
          studentId,
          data: {
            institutionId,
            academicYearId: klass.academicYearId,
            components: {
              marks: Object.fromEntries(
                Object.entries(computed.marks).filter(([key]) =>
                  config.assessments.some(
                    (c) => c.key === key && (c.level ?? 'subject') === 'subject',
                  ),
                ),
              ),
              retake: config.retake.level === 'unit' ? null : computed.retake,
            } as never,
            average: computed.result.average === null ? null : String(computed.result.average),
            status: computed.result.status,
            gradingRuleId: rule.id,
            ruleVersion: rule.version,
          },
        });
      } catch (error) {
        if (error instanceof GradingInputError) continue;
        throw error;
      }
    }
    await this.repository.tx(async (tx) => {
      for (const r of results) {
        await this.repository.upsertAverage(
          tx,
          { studentId: r.studentId, classId, subjectId },
          r.data,
        );
      }
      await this.events.publish(tx, E.averagesComputed, {
        classId,
        subjectId,
        academicYearId: klass.academicYearId,
        ruleId: rule.id,
        ruleVersion: rule.version,
        students: results.length,
      });
    });
    return results.length;
  }

  /** Recalcul de la cible d'une évaluation : moyennes de la matière ou notes de l'UE. */
  recomputeTarget(t: Target): Promise<number> {
    return t.teachingUnitId
      ? this.recomputeUnit(t.classId, t.teachingUnitId)
      : this.recompute(t.classId, t.subjectId!);
  }

  /**
   * Notes des composantes d'UE (examen d'UE, rattrapage d'UE) d'une classe, à partir des évaluations d'UE
   * validées, au barème de la règle. Le calcul de la moyenne de l'UE est fait par le moteur aux délibérations.
   */
  async recomputeUnit(classId: string, teachingUnitId: string): Promise<number> {
    const klass = await this.structure.getClass(classId);
    const rule = await this.ruleFor(klass);
    if (!rule) return 0;
    const config = rule.config as GradingConfig;
    const unitKeys = new Set(
      config.assessments.filter((c) => c.level === 'unit').map((c) => c.key),
    );
    const roster = await this.students.classRoster(classId);
    const assessments = await this.repository.assessmentsOf({
      classId,
      teachingUnitId,
      academicYearId: klass.academicYearId,
      status: 'validated',
    });
    if (assessments.length === 0) return 0;
    const grades = await this.repository.gradesFor(assessments.map((a) => a.id));
    const byKey = new Map(grades.map((g) => [`${g.assessmentId}:${g.studentId}`, g]));
    const studentIds = new Set([...roster.map((s) => s.id), ...grades.map((g) => g.studentId)]);
    const institutionId = currentInstitutionId();
    const results: { studentId: string; components: unknown }[] = [];
    for (const studentId of studentIds) {
      const marks: AssessmentMarks[] = assessments.map((a) => {
        const g = byKey.get(`${a.id}:${studentId}`);
        return {
          component: a.component,
          coefficient: a.coefficient.toString(),
          scale: scaleSpec(a.gradeScale),
          retake: a.examSession?.kind === 'retake',
          grade: g
            ? { state: g.state, value: g.value?.toString() ?? null, levelCode: g.levelCode }
            : undefined,
        };
      });
      const computed = componentMarks(config, marks);
      const marksOfUnit = Object.fromEntries(
        Object.entries(computed.marks).filter(([key]) => unitKeys.has(key)),
      );
      results.push({ studentId, components: { marks: marksOfUnit, retake: computed.retake } });
    }
    await this.repository.tx(async (tx) => {
      for (const r of results) {
        await this.repository.upsertUnitMark(
          tx,
          { studentId: r.studentId, classId, teachingUnitId },
          {
            institutionId,
            academicYearId: klass.academicYearId,
            components: r.components as never,
            gradingRuleId: rule.id,
            ruleVersion: rule.version,
          },
        );
      }
      await this.events.publish(tx, E.averagesComputed, {
        classId,
        teachingUnitId,
        academicYearId: klass.academicYearId,
        ruleId: rule.id,
        ruleVersion: rule.version,
        students: results.length,
      });
    });
    return results.length;
  }

  async unitMarks(query: UnitMarksQuery): Promise<UnitMarkDto[]> {
    const scope = await this.scope();
    if (
      scope.kind !== 'full' &&
      !(scope.kind === 'teacher' && inScope(scope, { ...query, subjectId: null }))
    ) {
      throw notFound('Classe introuvable.');
    }
    return this.unitMarkDtos(await this.repository.unitMarks(query));
  }

  private async unitMarkDtos(
    rows: Awaited<ReturnType<GradesRepository['unitMarks']>>,
  ): Promise<UnitMarkDto[]> {
    const unitNames = await this.unitNames(rows);
    const ruleNames = new Map<string, string>();
    for (const id of new Set(rows.map((r) => r.gradingRuleId))) {
      ruleNames.set(id, (await this.rules.get(id).catch(() => null))?.name ?? 'Règle');
    }
    return rows.map((r) => {
      const comp = r.components as {
        marks?: Record<string, string | number | null>;
        retake?: string | number | null;
      };
      return {
        studentId: r.studentId,
        studentName: `${r.student.lastName} ${r.student.firstName}`,
        matricule: r.student.matricule,
        teachingUnitId: r.teachingUnitId,
        unitName: unitNames.get(`${r.classId}:${r.teachingUnitId}`) ?? '',
        classId: r.classId,
        components: Object.fromEntries(
          Object.entries(comp.marks ?? {}).map(([k, v]) => [k, normMark(v)]),
        ),
        retake: normMark(comp.retake),
        ruleName: ruleNames.get(r.gradingRuleId) ?? 'Règle',
        ruleVersion: r.ruleVersion,
        computedAt: r.computedAt.toISOString(),
      };
    });
  }

  /** « code — intitulé » des UE, par « classe:UE ». */
  private async unitNames(
    rows: { classId: string; teachingUnitId: string | null }[],
  ): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    for (const classId of new Set(rows.filter((r) => r.teachingUnitId).map((r) => r.classId))) {
      const klass = await this.structure.getClass(classId).catch(() => null);
      const structure = klass ? await this.curricula.classStructure(klass) : null;
      for (const u of structure?.periods.flatMap((p) => p.units) ?? []) {
        names.set(`${classId}:${u.id}`, `${u.code} — ${u.name}`);
      }
    }
    return names;
  }

  async averages(query: SubjectAveragesQuery): Promise<SubjectAverageDto[]> {
    const scope = await this.scope();
    if (
      scope.kind !== 'full' &&
      !(scope.kind === 'teacher' && inScope(scope, { ...query, teachingUnitId: null }))
    ) {
      throw notFound('Classe introuvable.');
    }
    const rows = await this.repository.averages({
      classId: query.classId,
      subjectId: query.subjectId,
    });
    return this.averageDtos(rows);
  }

  private async averageDtos(
    rows: Awaited<ReturnType<GradesRepository['averages']>>,
  ): Promise<SubjectAverageDto[]> {
    const subjects = await this.structure.subjectNames([...new Set(rows.map((r) => r.subjectId))]);
    const ruleNames = new Map<string, string>();
    for (const id of new Set(rows.map((r) => r.gradingRuleId))) {
      ruleNames.set(id, (await this.rules.get(id).catch(() => null))?.name ?? 'Règle');
    }
    return rows.map((r) => {
      const comp = r.components as {
        marks?: Record<string, string | number | null>;
        retake?: string | number | null;
      };
      const norm = normMark;
      return {
        studentId: r.studentId,
        studentName: `${r.student.lastName} ${r.student.firstName}`,
        matricule: r.student.matricule,
        subjectId: r.subjectId,
        subjectName: subjects.get(r.subjectId) ?? '',
        classId: r.classId,
        components: Object.fromEntries(
          Object.entries(comp.marks ?? {}).map(([k, v]) => [k, norm(v)]),
        ),
        retake: norm(comp.retake),
        average: dec(r.average),
        status: r.status as SubjectAverageDto['status'],
        ruleName: ruleNames.get(r.gradingRuleId) ?? 'Règle',
        ruleVersion: r.ruleVersion,
        computedAt: r.computedAt.toISOString(),
      };
    });
  }

  // ─── Contrats publics (délibérations, module 13) ───

  /** Évaluations d'une classe pour une année : cible (matière ou UE), titre, statut, rattrapage. */
  async classAssessments(classId: string, academicYearId: string) {
    const rows = await this.repository.assessmentsOf({ classId, academicYearId });
    return rows.map((r) => ({
      id: r.id,
      subjectId: r.subjectId,
      teachingUnitId: r.teachingUnitId,
      title: r.title,
      status: r.status,
      retake: r.examSession?.kind === 'retake',
    }));
  }

  /**
   * Notes données au moteur pour une classe : notes de composantes de matière (moyennes de matière) et
   * notes de composantes d'UE, au barème de la règle, avec les notes de rattrapage.
   */
  async classMarks(classId: string) {
    const read = (c: unknown) => {
      const comp = (c ?? {}) as {
        marks?: Record<string, string | number | null>;
        retake?: string | number | null;
      };
      return { marks: comp.marks ?? {}, retake: comp.retake ?? null };
    };
    const [subjects, units] = await Promise.all([
      this.repository.averages({ classId }),
      this.repository.unitMarks({ classId }),
    ]);
    return {
      subjects: subjects.map((r) => ({
        studentId: r.studentId,
        subjectId: r.subjectId,
        ruleVersion: r.ruleVersion,
        ...read(r.components),
      })),
      units: units.map((r) => ({
        studentId: r.studentId,
        teachingUnitId: r.teachingUnitId,
        ruleVersion: r.ruleVersion,
        ...read(r.components),
      })),
    };
  }

  // ─── Fiche étudiant ───

  async studentGrades(studentId: string, query: StudentGradesQuery): Promise<StudentGradesDto> {
    const scope = await this.scope();
    if (scope.kind === 'student') {
      if (!scope.studentIds.includes(studentId)) throw notFound('Étudiant introuvable.');
    } else if (scope.kind === 'none') {
      throw notFound('Étudiant introuvable.');
    } else {
      await this.students.assertVisible(studentId, 'results');
    }
    const enrollment = await this.students.activeEnrollment(studentId);
    const academicYearId =
      query.academicYearId ??
      enrollment?.academicYearId ??
      (await this.years.resolveActive())?.id ??
      null;
    if (!academicYearId) return { academicYearId: null, subjects: [], units: [] };
    const classIds =
      enrollment?.classId && enrollment.academicYearId === academicYearId
        ? [enrollment.classId]
        : [];
    const and: Prisma.AssessmentWhereInput[] = [
      { academicYearId },
      { OR: [{ classId: { in: classIds } }, { grades: { some: { studentId } } }] },
    ];
    if (scope.kind === 'student') and.push({ status: 'validated' });
    if (scope.kind === 'teacher') and.push(this.scopeWhere(scope));
    const assessments = await this.repository.assessmentsOf({ AND: and });
    const grades = new Map(
      (
        await this.repository.studentGrades(
          studentId,
          assessments.map((a) => a.id),
        )
      ).map((g) => [g.assessmentId, g]),
    );
    const dtos = await this.dtos(assessments);
    // Réclamations (D-108) : la dernière de chaque note ; seul l'étudiant lui-même réclame.
    const userId = currentUserId();
    const self = userId ? (await this.students.ownStudentId(userId)) === studentId : false;
    const claims = await this.repository.latestClaims(
      studentId,
      [...grades.values()].map((g) => g.id),
    );
    const averages = await this.averageDtos(
      await this.repository.averages({ studentId, academicYearId }),
    );
    const unitMarks = await this.unitMarkDtos(
      await this.repository.unitMarks({ studentId, academicYearId }),
    );
    const groups = new Map<string, StudentGradesDto['subjects'][number]>();
    const unitGroups = new Map<string, StudentGradesDto['units'][number]>();
    for (const a of dtos) {
      const key = `${a.classId}:${a.subjectId ?? a.teachingUnitId}`;
      if (a.teachingUnitId) {
        if (!unitGroups.has(key)) {
          unitGroups.set(key, {
            teachingUnitId: a.teachingUnitId,
            unitName: a.subjectName,
            className: a.className,
            grades: [],
            marks:
              unitMarks.find(
                (m) => m.classId === a.classId && m.teachingUnitId === a.teachingUnitId,
              ) ?? null,
          });
        }
      } else if (!groups.has(key)) {
        groups.set(key, {
          subjectId: a.subjectId!,
          subjectName: a.subjectName,
          className: a.className,
          grades: [],
          average:
            averages.find((m) => m.classId === a.classId && m.subjectId === a.subjectId) ?? null,
        });
      }
      const g = grades.get(a.id);
      const showValue = scope.kind !== 'student' || a.status === 'validated';
      (a.teachingUnitId ? unitGroups.get(key)! : groups.get(key)!).grades.push({
        assessmentId: a.id,
        title: a.title,
        type: a.type,
        component: a.componentLabel ?? a.component,
        date: a.date,
        coefficient: a.coefficient,
        scaleLabel: a.gradeScale.label,
        status: a.status,
        retake: a.retake,
        state: showValue ? (g?.state ?? null) : null,
        value: showValue ? dec(g?.value) : null,
        levelCode: showValue ? (g?.levelCode ?? null) : null,
        comment: showValue ? (g?.comment ?? null) : null,
        claim: (() => {
          const c = g ? claims.get(g.id) : undefined;
          return showValue && c
            ? { id: c.id, status: c.status, reason: c.reason, response: c.response }
            : null;
        })(),
        canClaim:
          self &&
          a.status === 'validated' &&
          !!g?.lockedAt &&
          (g ? claims.get(g.id)?.status !== 'pending' : false),
      });
    }
    return {
      academicYearId,
      subjects: [...groups.values()].sort((x, y) =>
        x.subjectName.localeCompare(y.subjectName, 'fr'),
      ),
      units: [...unitGroups.values()].sort((x, y) => x.unitName.localeCompare(y.unitName, 'fr')),
    };
  }

  // ─── DTO ───

  async dtos(rows: AssessmentRow[]): Promise<AssessmentDto[]> {
    if (rows.length === 0) return [];
    const classIds = [...new Set(rows.map((r) => r.classId))];
    const classes = new Map<string, ClassDto>();
    for (const id of classIds) classes.set(id, await this.structure.getClass(id));
    const subjects = await this.structure.subjectNames([
      ...new Set(rows.flatMap((r) => (r.subjectId ? [r.subjectId] : []))),
    ]);
    const unitNames = await this.unitNames(rows);
    const headcounts = new Map<string, number>();
    for (const id of classIds) headcounts.set(id, (await this.students.classRoster(id)).length);
    const periodNames = new Map<string, string>();
    const componentLabels = new Map<string, Map<string, string>>();
    for (const klass of classes.values()) {
      if (!componentLabels.has(klass.id)) {
        const rule = await this.ruleFor(klass);
        componentLabels.set(
          klass.id,
          new Map((rule?.config.assessments ?? []).map((c) => [c.key, c.label])),
        );
      }
    }
    for (const yearId of new Set(rows.map((r) => r.academicYearId))) {
      const year = await this.years.get(yearId).catch(() => null);
      for (const p of year?.periods ?? []) periodNames.set(p.id, p.name);
    }
    const users = await this.repository.userNames(rows.map((r) => r.validatedById));
    return rows.map((r) => ({
      id: r.id,
      academicYearId: r.academicYearId,
      academicPeriodId: r.academicPeriodId,
      academicPeriodName: r.academicPeriodId ? (periodNames.get(r.academicPeriodId) ?? null) : null,
      classId: r.classId,
      className: classes.get(r.classId)?.name ?? '',
      level: r.teachingUnitId ? ('unit' as const) : ('subject' as const),
      subjectId: r.subjectId,
      teachingUnitId: r.teachingUnitId,
      subjectName: r.teachingUnitId
        ? (unitNames.get(`${r.classId}:${r.teachingUnitId}`) ?? 'UE')
        : (subjects.get(r.subjectId!) ?? ''),
      examSessionId: r.examSessionId,
      examSessionName: r.examSession?.name ?? null,
      retake: r.examSession?.kind === 'retake',
      title: r.title,
      type: r.type,
      component: r.component,
      componentLabel: componentLabels.get(r.classId)?.get(r.component) ?? null,
      gradeScale: scaleDto({ ...r.gradeScale, _count: { assessments: 1 } }),
      coefficient: r.coefficient.toString(),
      date: r.date ? toIsoDate(r.date) : null,
      status: r.status,
      notes: r.notes,
      graded: r._count.grades,
      headcount: headcounts.get(r.classId) ?? 0,
      validatedAt: r.validatedAt?.toISOString() ?? null,
      validatedByName: r.validatedById ? (users.get(r.validatedById) ?? null) : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private async correctionDtos(rows: CorrectionRow[]): Promise<GradeCorrectionDto[]> {
    if (rows.length === 0) return [];
    const users = await this.repository.userNames(
      rows.flatMap((r) => [r.requestedById, r.reviewedById]),
    );
    const subjects = await this.structure.subjectNames([
      ...new Set(
        rows.flatMap((r) => (r.grade.assessment.subjectId ? [r.grade.assessment.subjectId] : [])),
      ),
    ]);
    const unitNames = await this.unitNames(rows.map((r) => r.grade.assessment));
    const classNames = new Map<string, string>();
    for (const id of new Set(rows.map((r) => r.grade.assessment.classId))) {
      classNames.set(id, (await this.structure.getClass(id).catch(() => null))?.name ?? '');
    }
    return rows.map((r) => ({
      id: r.id,
      gradeId: r.gradeId,
      assessmentId: r.grade.assessmentId,
      assessmentTitle: r.grade.assessment.title,
      className: classNames.get(r.grade.assessment.classId) ?? '',
      subjectName: r.grade.assessment.teachingUnitId
        ? (unitNames.get(`${r.grade.assessment.classId}:${r.grade.assessment.teachingUnitId}`) ??
          'UE')
        : (subjects.get(r.grade.assessment.subjectId!) ?? ''),
      studentId: r.grade.studentId,
      studentName: `${r.grade.student.lastName} ${r.grade.student.firstName}`,
      matricule: r.grade.student.matricule,
      old: gradeText({ state: r.oldState, value: dec(r.oldValue), levelCode: r.oldLevelCode }),
      new: gradeText({ state: r.newState, value: dec(r.newValue), levelCode: r.newLevelCode }),
      reason: r.reason,
      status: r.status,
      requestedByName: users.get(r.requestedById) ?? null,
      requestedAt: r.requestedAt.toISOString(),
      reviewedByName: r.reviewedById ? (users.get(r.reviewedById) ?? null) : null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      reviewNote: r.reviewNote,
    }));
  }
}

import { HttpStatus, Injectable } from '@nestjs/common';
import {
  computeResults,
  GradingInputError,
  type GradingConfig,
  type GradingInput,
  type GradingResult,
  type MarkValue,
} from '@educore/shared';
import {
  DELIBERATION_DECISION_LABELS,
  DELIBERATION_SESSION_LABELS,
  DELIBERATION_STATUSES,
  type BulletinTemplate,
  type ClassDto,
  type DeliberationCheckDto,
  type DeliberationDecision,
  type DeliberationDetail,
  type DeliberationDto,
  type DeliberationInput,
  type DeliberationJuryInput,
  type DeliberationListQuery,
  type DeliberationResultChangeDto,
  type DeliberationResultDto,
  type DeliberationSettingsDto,
  type DeliberationSettingsInput,
  type DeliberationSheetDto,
  type DeliberationStatsDto,
  type DeliberationStatus,
  type JuryDecisionInput,
  type JuryRole,
  type PaginatedResult,
  type PromotionProposalDto,
  type StudentResultDto,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { CurriculaService, type ClassStructure } from '../academics/curricula.service';
import { StructureService } from '../academics/structure.service';
import { AttendanceService } from '../attendance/attendance.service';
import { GradesService } from '../grades/grades.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import {
  classStats,
  isBorderline,
  judged,
  mentionFor,
  proposeDecision,
  ranks,
  withJuryPoints,
} from './deliberation-rules';
import {
  DeliberationsAudit as A,
  DeliberationsEvents as E,
  DeliberationsPermissions as P,
} from './deliberations.permissions';
import {
  DeliberationsRepository,
  type DeliberationRow,
  type ResultRow,
} from './deliberations.repository';

/** Réglages par défaut (modifiables par l'établissement). */
export const DEFAULT_SETTINGS: DeliberationSettingsDto = {
  mentions: [
    { label: 'Passable', minAverage: 10 },
    { label: 'Assez bien', minAverage: 12 },
    { label: 'Bien', minAverage: 14 },
    { label: 'Très bien', minAverage: 16 },
  ],
  borderlineMargin: 0.5,
  retakeEnabled: true,
  appreciations: ['Félicitations', 'Encouragements', 'Tableau d’honneur', 'Avertissement', 'Blâme'],
  bulletinTemplate: 'deliberations.transcript_components',
};

/** Instantané figé au calcul (dans `deliberations.stats`) : structure, classe, matières, UE, règle. */
export interface DeliberationSnapshot extends DeliberationStatsDto {
  structure: ClassStructure['periods'];
  degreeName: string;
  programName: string;
  levelName: string;
  levelRank: number;
  passMark: number;
  unitPassMark: number;
  scaleMax: number;
  components: GradingConfig['assessments'];
  subjects: Record<string, { average: number | null; min: number | null; max: number | null }>;
  units: Record<string, { average: number | null; min: number | null; max: number | null }>;
}

/** Détail d'un résultat (figé) : résultat du moteur et rangs par matière et par UE. */
export interface ResultDetails {
  result: GradingResult | null;
  error: string | null;
  subjectRanks: Record<string, number | null>;
  unitRanks: Record<string, number | null>;
  unitCodes: Record<string, string>;
}

const ORDER = DELIBERATION_STATUSES;
const next = (s: DeliberationStatus): DeliberationStatus | null =>
  ORDER[ORDER.indexOf(s) + 1] ?? null;
const previous = (s: DeliberationStatus): DeliberationStatus | null =>
  ORDER.indexOf(s) > 0 ? ORDER[ORDER.indexOf(s) - 1]! : null;
const num = (v: Prisma.Decimal | null | undefined): number | null =>
  v === null || v === undefined ? null : Number(v.toString());
const EARNED = new Set(['validated', 'compensated', 'capitalized']);

/**
 * Délibérations (module 13, PRD §8.5) : étapes de la saisie à la publication, calcul des résultats par le moteur
 * `@educore/shared` avec la règle de la formation (aucune formule ici), proposition de décision, jury, validation
 * officielle qui verrouille les résultats (déclencheur en base), publication et réouverture exceptionnelle.
 */
@Injectable()
export class DeliberationsService {
  constructor(
    private readonly repository: DeliberationsRepository,
    private readonly structure: StructureService,
    private readonly curricula: CurriculaService,
    private readonly grades: GradesService,
    private readonly students: StudentsService,
    private readonly years: AcademicYearsService,
    private readonly attendance: AttendanceService,
    private readonly access: TeachersAccess,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  // ─── Réglages ───

  async settings(): Promise<DeliberationSettingsDto> {
    const row = await this.repository.settings();
    if (!row) return DEFAULT_SETTINGS;
    return {
      mentions: (row.mentions as DeliberationSettingsDto['mentions']).sort(
        (a, b) => a.minAverage - b.minAverage,
      ),
      borderlineMargin: Number(row.borderlineMargin.toString()),
      retakeEnabled: row.retakeEnabled,
      appreciations: row.appreciations as string[],
      bulletinTemplate: row.bulletinTemplate as BulletinTemplate,
    };
  }

  async updateSettings(input: DeliberationSettingsInput): Promise<DeliberationSettingsDto> {
    await this.assertFull(P.manage);
    const before = await this.settings();
    await this.repository.tx(async (tx) => {
      await this.repository.saveSettings(tx, currentInstitutionId(), {
        mentions: [...input.mentions].sort((a, b) => a.minAverage - b.minAverage) as never,
        borderlineMargin: String(input.borderlineMargin),
        retakeEnabled: input.retakeEnabled,
        appreciations: input.appreciations as never,
        bulletinTemplate: input.bulletinTemplate,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        { action: A.settingsUpdated, entity: 'deliberation_settings', before, after: input },
        tx,
      );
    });
    return this.settings();
  }

  /** Réglages de l'établissement : réservés à la direction des études (portée complète). */
  assertManager(): Promise<void> {
    return this.assertFull(P.manage);
  }

  // ─── Portée ───

  private async assertFull(permission: string): Promise<void> {
    if (!(await this.access.hasFull(permission))) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Action réservée à la direction des études.',
      );
    }
  }

  /** Classes visibles : toutes (droit complet), ou celles de l'enseignant. */
  private async visibleClassIds(): Promise<string[] | null> {
    if (await this.access.hasFull(P.read)) return null;
    return this.access.assignedClassIds();
  }

  private async row(id: string): Promise<DeliberationRow> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Délibération introuvable.');
    const classes = await this.visibleClassIds();
    if (classes && !classes.includes(row.classId)) throw notFound('Délibération introuvable.');
    return row;
  }

  // ─── Liste, création, suppression ───

  async list(query: DeliberationListQuery): Promise<PaginatedResult<DeliberationDto>> {
    const and: Prisma.DeliberationWhereInput[] = [];
    const classes = await this.visibleClassIds();
    if (classes) and.push({ classId: { in: classes } });
    const yearId =
      query.academicYearId ?? (query.classId ? undefined : (await this.years.resolveActive())?.id);
    if (yearId) and.push({ academicYearId: yearId });
    if (query.classId) and.push({ classId: query.classId });
    if (query.status) and.push({ status: query.status });
    if (query.q) and.push({ title: { contains: query.q, mode: 'insensitive' } });
    const { total, rows } = await this.repository.list({
      where: { AND: and },
      orderBy: orderByFrom(
        query.sort,
        ['title', 'status', 'createdAt'],
        [{ createdAt: 'desc' }],
      ) as Prisma.DeliberationOrderByWithRelationInput[],
      ...skipTake(query),
    });
    return paginated(await this.dtos(rows), total, query);
  }

  async create(input: DeliberationInput): Promise<DeliberationDetail> {
    await this.assertFull(P.manage);
    const klass = await this.structure.getClass(input.classId);
    const year = await this.years.get(klass.academicYearId);
    if (year.status === 'closed') {
      throw conflict('YEAR_CLOSED', 'L’année académique est clôturée : lecture seule.');
    }
    const structure = await this.curricula.classStructure(klass);
    if (!structure) {
      throw conflict(
        'NO_CURRICULUM',
        'Aucune maquette pour la formation de cette classe cette année : créez-la d’abord (Académique → Maquettes).',
      );
    }
    const periodIndex = input.kind === 'period' ? input.periodIndex! : null;
    const period = periodIndex ? structure.periods[periodIndex - 1] : null;
    if (input.kind === 'period' && !period) {
      throw notFound('Cette période n’existe pas pour ce niveau.');
    }
    const session = input.session ?? 'normal';
    const title =
      input.title ??
      `${period ? period.label : `Année ${year.name}`} — ${DELIBERATION_SESSION_LABELS[session].toLowerCase()}`;
    const id = await this.repository
      .tx(async (tx) => {
        const created = await this.repository.create(tx, {
          institutionId: currentInstitutionId(),
          academicYearId: klass.academicYearId,
          classId: klass.id,
          kind: input.kind,
          periodIndex,
          session,
          title,
          createdById: currentUserId(),
        });
        await this.audit.log(
          {
            action: A.created,
            entity: 'deliberation',
            entityId: created.id,
            after: { ...input, title },
          },
          tx,
        );
        return created.id;
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw conflict(
            'DELIBERATION_EXISTS',
            'Une délibération existe déjà pour cette classe, cette période et cette session.',
          );
        }
        throw error;
      });
    return this.get(id);
  }

  /** Suppression (logique) avant la clôture de la saisie seulement. */
  async remove(id: string): Promise<void> {
    await this.assertFull(P.manage);
    const row = await this.row(id);
    if (!['entry', 'verification'].includes(row.status)) {
      throw conflict(
        'DELIBERATION_STARTED',
        'Seule une délibération pas encore close à la saisie peut être supprimée.',
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.update(tx, id, { deletedAt: new Date(), updatedById: currentUserId() });
      await this.audit.log({ action: A.deleted, entity: 'deliberation', entityId: id }, tx);
    });
  }

  async get(id: string): Promise<DeliberationDetail> {
    const row = await this.row(id);
    const [dto] = await this.dtos([row]);
    const perms = currentContext().permissions;
    const full = await this.access.hasFull(P.manage);
    const transitions = await this.repository.transitions(id);
    const names = await this.repository.userNames(transitions.map((t) => t.byId));
    const stats = row.stats as unknown as DeliberationSnapshot | null;
    const locked = row.status === 'validated' || row.status === 'published';
    return {
      ...dto!,
      jury: row.jury.map((m) => ({
        name: m.name,
        role: m.role as JuryRole,
        teacherId: m.teacherId,
      })),
      check: await this.check(row),
      can: {
        advance: full && !locked && row.status !== 'decided',
        back: full && !locked && row.status !== 'entry',
        edit: full && ['computed', 'prepared', 'jury'].includes(row.status),
        validate: row.status === 'decided' && !!perms?.has(P.validate),
        publish: row.status === 'validated' && !!perms?.has(P.publish),
        reopen: locked && !!perms?.has(P.reopen),
        documents: full && locked,
      },
      next: next(row.status),
      previous: previous(row.status),
      stats: stats
        ? {
            headcount: stats.headcount,
            average: stats.average,
            min: stats.min,
            max: stats.max,
            decisions: await this.decisionCounts(id),
          }
        : null,
      transitions: transitions.map((t) => ({
        from: t.fromStatus,
        to: t.toStatus,
        reason: t.reason,
        byName: t.byId ? (names.get(t.byId) ?? null) : null,
        at: t.createdAt.toISOString(),
      })),
      minutesDocumentId: row.minutesDocumentId,
    };
  }

  private async decisionCounts(id: string) {
    const counts: Partial<Record<DeliberationDecision, number>> = {};
    for (const r of await this.repository.results(id)) {
      counts[r.decision] = (counts[r.decision] ?? 0) + 1;
    }
    return counts;
  }

  // ─── Contrôle des notes ───

  /** Matières et UE de la délibération (période, ou toutes les périodes du niveau). */
  private scopeOf(row: DeliberationRow, structure: ClassStructure) {
    const periods =
      row.kind === 'period'
        ? structure.periods.filter((p) => p.index === row.periodIndex)
        : structure.periods;
    const units = periods.flatMap((p) => p.units);
    return { periods, units, subjects: units.flatMap((u) => u.subjects) };
  }

  async check(row: DeliberationRow): Promise<DeliberationCheckDto> {
    const klass = await this.structure.getClass(row.classId);
    const [rule, structure, roster] = await Promise.all([
      this.grades.ruleFor(klass),
      this.curricula.classStructure(klass),
      this.students.classRoster(row.classId),
    ]);
    const result: DeliberationCheckDto = {
      ready: false,
      missingRule: !rule,
      missingCurriculum: !structure,
      pendingAssessments: [],
      withoutGrades: [],
      students: roster.length,
    };
    if (!rule || !structure) return result;
    const config = rule.config as GradingConfig;
    const { units, subjects } = this.scopeOf(row, structure);
    const subjectIds = new Set(subjects.map((s) => s.subjectId));
    const unitIds = new Set(units.map((u) => u.id));
    const names = new Map<string, string>([
      ...subjects.map((s) => [s.subjectId, `${s.code} — ${s.name}`] as const),
      ...units.map((u) => [u.id, `UE ${u.code} — ${u.name}`] as const),
    ]);
    const assessments = (
      await this.grades.classAssessments(row.classId, row.academicYearId)
    ).filter(
      (a) =>
        (a.subjectId ? subjectIds.has(a.subjectId) : unitIds.has(a.teachingUnitId!)) &&
        (row.session === 'retake' || !a.retake),
    );
    result.pendingAssessments = assessments
      .filter((a) => a.status === 'open' || a.status === 'closed')
      .map((a) => ({
        target: names.get(a.subjectId ?? a.teachingUnitId!) ?? '',
        title: a.title,
        status: a.status === 'open' ? 'Saisie ouverte' : 'Saisie close, à valider',
      }));
    const validated = new Set(
      assessments
        .filter((a) => a.status === 'validated')
        .map((a) => a.subjectId ?? a.teachingUnitId!),
    );
    const subjectLevel = config.assessments.some((c) => (c.level ?? 'subject') === 'subject');
    const unitLevel = config.assessments.some((c) => c.level === 'unit');
    if (subjectLevel) {
      for (const s of subjects)
        if (!validated.has(s.subjectId)) result.withoutGrades.push(names.get(s.subjectId)!);
    }
    if (unitLevel) {
      for (const u of units) if (!validated.has(u.id)) result.withoutGrades.push(names.get(u.id)!);
    }
    result.ready = result.pendingAssessments.length === 0 && roster.length > 0 && units.length > 0;
    return result;
  }

  // ─── Étapes ───

  /** Étape suivante, avec les contrôles propres à chaque passage. */
  async advance(id: string): Promise<DeliberationDetail> {
    const row = await this.row(id);
    const to = next(row.status);
    if (
      !to ||
      row.status === 'decided' ||
      row.status === 'validated' ||
      row.status === 'published'
    ) {
      throw conflict(
        'INVALID_STATUS',
        row.status === 'decided'
          ? 'La validation officielle se fait par l’action « Valider ».'
          : 'Aucune étape suivante depuis cet état.',
      );
    }
    await this.assertFull(P.manage);
    if (to === 'entry_closed') {
      const check = await this.check(row);
      if (!check.ready) {
        throw conflict(
          'GRADES_NOT_READY',
          check.missingRule || check.missingCurriculum
            ? 'Règle de calcul ou maquette manquante pour cette classe.'
            : check.students === 0
              ? 'Aucun étudiant dans cette classe.'
              : `${check.pendingAssessments.length} évaluation(s) ne sont pas encore validées.`,
          check,
        );
      }
    }
    if (to === 'computed') {
      await this.compute(row, true);
      return this.get(id);
    }
    if (to === 'prepared') {
      if (!row.jury.some((m) => m.role === 'president') || !row.meetingAt) {
        throw conflict(
          'JURY_INCOMPLETE',
          'Indiquez la date de la réunion et le président du jury avant de préparer les résultats.',
        );
      }
    }
    if (to === 'decided') {
      const pending = (await this.repository.results(id)).filter((r) => r.decision === 'pending');
      if (pending.length > 0) {
        throw conflict(
          'DECISIONS_PENDING',
          `${pending.length} étudiant(s) sans décision du jury (« En attente »).`,
        );
      }
    }
    await this.move(row, to, A.advanced);
    return this.get(id);
  }

  /** Retour à l'étape précédente (avant la validation officielle). */
  async back(id: string): Promise<DeliberationDetail> {
    await this.assertFull(P.manage);
    const row = await this.row(id);
    const to = previous(row.status);
    if (!to || row.status === 'validated' || row.status === 'published') {
      throw conflict(
        'INVALID_STATUS',
        'Une délibération validée ne revient en arrière que par une réouverture exceptionnelle.',
      );
    }
    await this.move(row, to, A.steppedBack);
    return this.get(id);
  }

  private async move(
    row: DeliberationRow,
    to: DeliberationStatus,
    action: string,
    extra: Prisma.DeliberationUncheckedUpdateManyInput = {},
    reason: string | null = null,
    inTx?: (tx: Parameters<Parameters<DeliberationsRepository['tx']>[0]>[0]) => Promise<void>,
  ): Promise<void> {
    await this.repository.tx(async (tx) => {
      if (inTx) await inTx(tx);
      const moved = await this.repository.move(tx, row.id, row.status, {
        status: to,
        updatedById: currentUserId(),
        ...extra,
      });
      if (moved.count === 0) throw conflict('INVALID_STATUS', 'L’étape a changé entre-temps.');
      await this.repository.addTransition(tx, {
        institutionId: currentInstitutionId(),
        deliberationId: row.id,
        fromStatus: row.status,
        toStatus: to,
        reason,
        byId: currentUserId(),
      });
      await this.audit.log(
        {
          action,
          entity: 'deliberation',
          entityId: row.id,
          before: { status: row.status },
          after: { status: to, ...(reason ? { reason } : {}) },
        },
        tx,
      );
    });
  }

  /** Recalcul des résultats (étape « Moyennes calculées », avant le jury). */
  async recompute(id: string): Promise<DeliberationDetail> {
    await this.assertFull(P.manage);
    const row = await this.row(id);
    if (row.status !== 'computed') {
      throw conflict(
        'INVALID_STATUS',
        'Le recalcul se fait à l’étape « Moyennes calculées », avant la préparation des résultats.',
      );
    }
    await this.compute(row, false);
    return this.get(id);
  }

  /**
   * Calcul : moyennes de matière et notes d'UE recalculées (module 12), puis résultats de chaque étudiant par le
   * moteur avec la règle de la formation, propositions de décision, mentions, cas limites, rangs et statistiques.
   * Toutes les lectures se font avant la transaction (isolation par établissement).
   */
  private async compute(row: DeliberationRow, advance: boolean): Promise<void> {
    const klass = await this.structure.getClass(row.classId);
    const [rule, structure, settings, roster] = await Promise.all([
      this.grades.ruleFor(klass),
      this.curricula.classStructure(klass),
      this.settings(),
      this.students.classRoster(row.classId),
    ]);
    if (!rule || !structure) {
      throw conflict(
        'GRADES_NOT_READY',
        'Règle de calcul ou maquette manquante pour cette classe.',
      );
    }
    const config = rule.config as GradingConfig;
    const { periods, units, subjects } = this.scopeOf(row, structure);
    for (const subjectId of new Set(subjects.map((s) => s.subjectId))) {
      await this.grades.recompute(row.classId, subjectId);
    }
    if (config.assessments.some((c) => c.level === 'unit') || config.retake.level === 'unit') {
      for (const u of units) await this.grades.recomputeUnit(row.classId, u.id);
    }
    const marks = await this.grades.classMarks(row.classId);
    const subjectMarks = new Map(marks.subjects.map((m) => [`${m.studentId}:${m.subjectId}`, m]));
    const unitMarks = new Map(marks.units.map((m) => [`${m.studentId}:${m.teachingUnitId}`, m]));
    const retakeSession = row.session === 'retake';

    // Capitalisation (redoublants) : UE acquises lors d'une année précédente, retrouvées par leur code.
    const capitalized = new Map<string, Map<string, number>>();
    if (config.capitalizeUnits) {
      for (const p of await this.repository.previousResults(
        roster.map((s) => s.id),
        row.academicYearId,
      )) {
        const d = p.details as unknown as ResultDetails;
        const own = capitalized.get(p.studentId) ?? new Map<string, number>();
        for (const u of (d.result?.periods ?? []).flatMap((x) => x.units)) {
          const code = d.unitCodes?.[u.id];
          if (code && EARNED.has(u.status) && u.average !== null) own.set(code, u.average);
        }
        capitalized.set(p.studentId, own);
      }
    }

    const absences = await this.absences(row, klass);
    const computed: {
      studentId: string;
      result: GradingResult | null;
      error: string | null;
    }[] = [];
    for (const student of roster) {
      const caps = capitalized.get(student.id);
      const input: GradingInput = {
        periods: periods.map((p) => ({
          id: `p${p.index}`,
          label: p.label,
          units: p.units.map((u) => ({
            id: u.id,
            label: `${u.code} — ${u.name}`,
            credits: u.credits,
            coefficient: u.coefficient,
            ...(caps?.has(u.code) ? { capitalizedAverage: caps.get(u.code)! } : {}),
            subjects: u.subjects.map((s) => ({
              id: s.lineId,
              label: s.name,
              coefficient: s.coefficient,
              credits: s.credits,
            })),
          })),
        })),
        marks: {},
        retakeMarks: {},
        unitMarks: {},
        unitRetakeMarks: {},
      };
      for (const s of subjects) {
        const m = subjectMarks.get(`${student.id}:${s.subjectId}`);
        if (!m) continue;
        input.marks[s.lineId] = m.marks as Record<string, MarkValue>;
        if (retakeSession && m.retake !== null)
          input.retakeMarks![s.lineId] = m.retake as MarkValue;
      }
      for (const u of units) {
        const m = unitMarks.get(`${student.id}:${u.id}`);
        if (!m) continue;
        input.unitMarks![u.id] = m.marks as Record<string, MarkValue>;
        if (retakeSession && m.retake !== null)
          input.unitRetakeMarks![u.id] = m.retake as MarkValue;
      }
      try {
        computed.push({
          studentId: student.id,
          result: computeResults(config, input),
          error: null,
        });
      } catch (error) {
        if (!(error instanceof GradingInputError)) throw error;
        computed.push({ studentId: student.id, result: null, error: error.message });
      }
    }

    // Rangs et statistiques de la classe.
    const judgedOf = new Map(
      computed.map((c) => [c.studentId, c.result ? judged(c.result, row.kind) : null]),
    );
    const generalRanks = ranks(
      computed.map((c) => ({
        key: c.studentId,
        value: judgedOf.get(c.studentId)?.average ?? null,
      })),
    );
    const subjectValues = new Map<string, { key: string; value: number | null }[]>();
    const unitValues = new Map<string, { key: string; value: number | null }[]>();
    for (const c of computed) {
      for (const u of (c.result?.periods ?? []).flatMap((p) => p.units)) {
        unitValues.set(u.id, [
          ...(unitValues.get(u.id) ?? []),
          { key: c.studentId, value: u.average },
        ]);
        for (const s of u.subjects) {
          subjectValues.set(s.id, [
            ...(subjectValues.get(s.id) ?? []),
            { key: c.studentId, value: s.average },
          ]);
        }
      }
    }
    const subjectRanks = new Map([...subjectValues].map(([id, v]) => [id, ranks(v)]));
    const unitRanks = new Map([...unitValues].map(([id, v]) => [id, ranks(v)]));
    const general = classStats(computed.map((c) => judgedOf.get(c.studentId)?.average ?? null));
    const passMark = row.kind === 'period' ? config.period.passMark : config.year.passMark;
    const unitCodes = Object.fromEntries(units.map((u) => [u.id, u.code]));
    const snapshot: DeliberationSnapshot = {
      ...general,
      decisions: {},
      structure: periods,
      degreeName: structure.degreeName,
      programName: structure.programName,
      levelName: structure.levelName,
      levelRank: structure.levelRank,
      passMark,
      unitPassMark: config.unit.passMark,
      scaleMax: config.scale.max,
      components: config.assessments,
      subjects: Object.fromEntries(
        [...subjectValues].map(([id, v]) => {
          const s = classStats(v.map((x) => x.value));
          return [id, { average: s.average, min: s.min, max: s.max }];
        }),
      ),
      units: Object.fromEntries(
        [...unitValues].map(([id, v]) => {
          const s = classStats(v.map((x) => x.value));
          return [id, { average: s.average, min: s.min, max: s.max }];
        }),
      ),
    };

    // Dernier niveau de la formation : pas de passage conditionnel (aucun niveau suivant).
    const program = await this.structure.getProgram(klass.programId);
    const finalLevel = program.levels.every((l) => l.rank <= structure.levelRank);
    const institutionId = currentInstitutionId();
    const userId = currentUserId();
    await this.repository.tx(async (tx) => {
      await this.repository.deleteResults(
        tx,
        row.id,
        roster.map((s) => s.id),
      );
      for (const c of computed) {
        const j = judgedOf.get(c.studentId) ?? null;
        const engineStatus = j?.engineStatus ?? 'incomplete';
        const decision = proposeDecision(
          row.kind,
          row.session,
          engineStatus,
          settings.retakeEnabled,
          finalLevel,
        );
        const average = j?.average ?? null;
        const mention = mentionFor(average, decision, settings.mentions);
        const flatUnits = (j?.periods ?? []).flatMap((p) => p.units);
        const details: ResultDetails = {
          result: c.result,
          error: c.error,
          subjectRanks: Object.fromEntries(
            flatUnits.flatMap((u) =>
              u.subjects.map((s) => [s.id, subjectRanks.get(s.id)?.get(c.studentId) ?? null]),
            ),
          ),
          unitRanks: Object.fromEntries(
            flatUnits.map((u) => [u.id, unitRanks.get(u.id)?.get(c.studentId) ?? null]),
          ),
          unitCodes,
        };
        const data = {
          institutionId,
          average: average === null ? null : String(average),
          credits: j?.credits ?? 0,
          creditsEarned: j?.creditsEarned ?? 0,
          rank: generalRanks.get(c.studentId) ?? null,
          engineStatus,
          borderline: isBorderline(
            average,
            passMark,
            settings.borderlineMargin,
            flatUnits,
            config.unit.passMark,
          ),
          proposedDecision: decision,
          proposedMention: mention,
          decision,
          mention,
          juryPoints: null,
          finalAverage: average === null ? null : String(average),
          juryNote: null,
          appreciation: null,
          observation: null,
          absences: absences?.get(c.studentId) ?? (absences ? 0 : null),
          details: details as never,
          updatedById: userId,
        };
        await this.repository.upsertResult(
          tx,
          { deliberationId: row.id, studentId: c.studentId },
          data,
        );
      }
      await this.repository.update(tx, row.id, {
        gradingRuleId: rule.id,
        ruleVersion: rule.version,
        computedAt: new Date(),
        stats: snapshot as never,
        updatedById: userId,
      });
      await this.audit.log(
        {
          action: A.computed,
          entity: 'deliberation',
          entityId: row.id,
          after: {
            ruleId: rule.id,
            ruleVersion: rule.version,
            students: computed.length,
            errors: computed.filter((c) => c.error).length,
          },
        },
        tx,
      );
    });
    if (advance) await this.move(row, 'computed', A.advanced);
  }

  /** Absences sur la période (module 11), par étudiant ; null si les présences ne sont pas lisibles. */
  private async absences(
    row: DeliberationRow,
    klass: ClassDto,
  ): Promise<Map<string, number> | null> {
    try {
      const year = await this.years.get(klass.academicYearId);
      let from: string | undefined;
      let to: string | undefined;
      if (row.kind === 'period') {
        const terms = year.periods
          .filter((p) => p.type === 'semester' || p.type === 'trimester')
          .sort((a, b) => a.startDate.localeCompare(b.startDate));
        const term = terms[row.periodIndex! - 1];
        if (term) {
          from = term.startDate;
          to = term.endDate;
        }
      }
      const rows = await this.attendance.stats({
        groupBy: 'student',
        academicYearId: klass.academicYearId,
        classId: klass.id,
        from,
        to,
      });
      return new Map(rows.map((r) => [r.key, r.absent + r.excused]));
    } catch {
      return null;
    }
  }

  // ─── Jury ───

  async setJury(id: string, input: DeliberationJuryInput): Promise<DeliberationDetail> {
    await this.assertFull(P.manage);
    const row = await this.row(id);
    if (
      !['entry', 'verification', 'entry_closed', 'computed', 'prepared', 'jury'].includes(
        row.status,
      )
    ) {
      throw conflict('INVALID_STATUS', 'Le jury ne se modifie plus après les décisions.');
    }
    if (input.members.filter((m) => m.role === 'president').length > 1) {
      throw conflict('ONE_PRESIDENT', 'Un seul président de jury.');
    }
    await this.repository.tx(async (tx) => {
      await this.repository.replaceJury(
        tx,
        id,
        currentInstitutionId(),
        input.members.map((m) => ({ name: m.name, role: m.role, teacherId: m.teacherId ?? null })),
      );
      await this.repository.update(tx, id, {
        meetingAt: input.meetingAt ? new Date(input.meetingAt) : null,
        location: input.location ?? null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.juryUpdated,
          entity: 'deliberation_jury',
          entityId: id,
          before: { members: row.jury.map((m) => m.name), meetingAt: row.meetingAt },
          after: input,
        },
        tx,
      );
    });
    return this.get(id);
  }

  // ─── Tableau de délibération et décisions ───

  async sheet(id: string): Promise<DeliberationSheetDto> {
    const row = await this.row(id);
    const [dto] = await this.dtos([row]);
    const snapshot = row.stats as unknown as DeliberationSnapshot | null;
    const settings = await this.settings();
    const results = await this.repository.results(id);
    const units = (snapshot?.structure ?? []).flatMap((p) =>
      p.units.map((u) => ({
        id: u.id,
        code: u.code,
        name: u.name,
        credits: u.credits,
        periodLabel: p.label,
      })),
    );
    return {
      deliberation: dto!,
      units,
      results: results.map((r) => this.resultDto(r, snapshot, settings.borderlineMargin)),
      passMark: snapshot?.passMark ?? 10,
      mentions: settings.mentions.map((m) => m.label),
      appreciations: settings.appreciations,
    };
  }

  private resultDto(
    r: ResultRow,
    snapshot: DeliberationSnapshot | null,
    margin: number,
  ): DeliberationResultDto {
    const d = r.details as unknown as ResultDetails;
    const units: DeliberationResultDto['units'] = {};
    for (const u of (d.result?.periods ?? []).flatMap((p) => p.units)) {
      const pass = snapshot?.unitPassMark ?? 10;
      units[u.id] = {
        average: u.average,
        status: u.status,
        borderline:
          margin > 0 && u.average !== null && u.average < pass && u.average >= pass - margin,
      };
    }
    return {
      id: r.id,
      studentId: r.studentId,
      matricule: r.student.matricule,
      firstName: r.student.firstName,
      lastName: r.student.lastName,
      average: num(r.average),
      finalAverage: num(r.finalAverage),
      credits: r.credits,
      creditsEarned: r.creditsEarned,
      rank: r.rank,
      engineStatus: r.engineStatus,
      borderline: r.borderline,
      proposedDecision: r.proposedDecision,
      proposedMention: r.proposedMention,
      decision: r.decision,
      mention: r.mention,
      juryPoints: num(r.juryPoints),
      juryNote: r.juryNote,
      appreciation: r.appreciation,
      observation: r.observation,
      absences: r.absences,
      locked: !!r.lockedAt,
      units,
      bulletinDocumentId: r.bulletinDocumentId,
      attestationDocumentId: r.attestationDocumentId,
    };
  }

  /** Décision du jury pour un étudiant (réunion du jury) : motif obligatoire si elle s'écarte de la proposition. */
  async decide(resultId: string, input: JuryDecisionInput): Promise<DeliberationResultDto> {
    await this.assertFull(P.manage);
    const found = await this.repository.findResult(resultId);
    if (!found) throw notFound('Résultat introuvable.');
    const row = await this.row(found.deliberationId);
    if (row.status !== 'jury') {
      throw conflict('INVALID_STATUS', 'Les décisions se prennent pendant la réunion du jury.');
    }
    const settings = await this.settings();
    const snapshot = row.stats as unknown as DeliberationSnapshot;
    if (input.appreciation && !settings.appreciations.includes(input.appreciation)) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'UNKNOWN_APPRECIATION',
        `Appréciation inconnue (${settings.appreciations.join(', ')}).`,
      );
    }
    const points = input.juryPoints ?? null;
    const average = num(found.average);
    const finalAverage = withJuryPoints(average, points, snapshot.scaleMax);
    const mention =
      input.decision !== 'admitted'
        ? null
        : input.mention !== undefined
          ? input.mention
          : mentionFor(finalAverage, 'admitted', settings.mentions);
    if (mention && !settings.mentions.some((m) => m.label === mention)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'UNKNOWN_MENTION', 'Mention inconnue.');
    }
    const beforePoints = num(found.juryPoints);
    const changed =
      input.decision !== found.decision || mention !== found.mention || points !== beforePoints;
    const departs = input.decision !== found.proposedDecision || points !== null;
    const reason = input.reason ?? null;
    if (changed && departs && !reason) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'REASON_REQUIRED',
        'Indiquez le motif de la décision du jury (écart à la proposition ou points de jury).',
      );
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateResult(tx, resultId, {
        decision: input.decision,
        mention,
        juryPoints: points === null ? null : String(points),
        finalAverage: finalAverage === null ? null : String(finalAverage),
        juryNote: departs ? (reason ?? found.juryNote) : (reason ?? null),
        appreciation: input.appreciation ?? null,
        observation: input.observation ?? null,
        updatedById: currentUserId(),
      });
      if (changed) {
        await this.repository.addChange(tx, {
          institutionId: currentInstitutionId(),
          resultId,
          beforeDecision: found.decision,
          afterDecision: input.decision,
          beforeMention: found.mention,
          afterMention: mention,
          beforePoints: found.juryPoints,
          afterPoints: points === null ? null : String(points),
          reason: reason ?? 'Décision conforme à la proposition',
          changedById: currentUserId(),
        });
      }
      await this.audit.log(
        {
          action: A.decided,
          entity: 'deliberation_result',
          entityId: resultId,
          before: { decision: found.decision, mention: found.mention, juryPoints: beforePoints },
          after: { decision: input.decision, mention, juryPoints: points, reason },
        },
        tx,
      );
    });
    const updated = (await this.repository.results(row.id)).find((r) => r.id === resultId)!;
    return this.resultDto(updated, snapshot, settings.borderlineMargin);
  }

  async changes(resultId: string): Promise<DeliberationResultChangeDto[]> {
    const found = await this.repository.findResult(resultId);
    if (!found) throw notFound('Résultat introuvable.');
    await this.row(found.deliberationId);
    const rows = await this.repository.changes(resultId);
    const names = await this.repository.userNames(rows.map((r) => r.changedById));
    return rows.map((r) => ({
      beforeDecision: r.beforeDecision,
      afterDecision: r.afterDecision,
      beforeMention: r.beforeMention,
      afterMention: r.afterMention,
      beforePoints: num(r.beforePoints),
      afterPoints: num(r.afterPoints),
      reason: r.reason,
      byName: r.changedById ? (names.get(r.changedById) ?? null) : null,
      at: r.createdAt.toISOString(),
    }));
  }

  // ─── Validation officielle, publication, réouverture ───

  /** Validation officielle : résultats verrouillés (déclencheur), historique conservé. */
  async validate(id: string): Promise<DeliberationDetail> {
    const row = await this.row(id);
    if (row.status !== 'decided') {
      throw conflict('INVALID_STATUS', 'Seules des décisions du jury arrêtées se valident.');
    }
    const now = new Date();
    await this.move(
      row,
      'validated',
      A.validated,
      { validatedAt: now, validatedById: currentUserId() },
      null,
      async (tx) => {
        await this.repository.lockResults(tx, id, now);
        await this.events.publish(tx, E.validated, {
          deliberationId: id,
          classId: row.classId,
          academicYearId: row.academicYearId,
          kind: row.kind,
          periodIndex: row.periodIndex,
        });
      },
    );
    return this.get(id);
  }

  async publish(id: string): Promise<DeliberationDetail> {
    const row = await this.row(id);
    if (row.status !== 'validated') {
      throw conflict('INVALID_STATUS', 'Seule une délibération validée se publie.');
    }
    const results = await this.repository.results(id);
    await this.move(
      row,
      'published',
      A.published,
      { publishedAt: new Date(), publishedById: currentUserId() },
      null,
      async (tx) => {
        await this.events.publish(tx, E.published, {
          deliberationId: id,
          classId: row.classId,
          academicYearId: row.academicYearId,
          studentIds: results.map((r) => r.studentId),
        });
      },
    );
    return this.get(id);
  }

  /** Réouverture exceptionnelle (motif, audit) : retour à la réunion du jury, résultats déverrouillés. */
  async reopen(id: string, reason: string): Promise<DeliberationDetail> {
    const row = await this.row(id);
    if (row.status !== 'validated' && row.status !== 'published') {
      throw conflict('INVALID_STATUS', 'Seule une délibération validée ou publiée se rouvre.');
    }
    await this.move(
      row,
      'jury',
      A.reopened,
      { publishedAt: null, publishedById: null, reopenCount: { increment: 1 } },
      reason,
      async (tx) => {
        await this.repository.allowReopen(tx);
        await this.repository.lockResults(tx, id, null);
        await this.events.publish(tx, E.reopened, {
          deliberationId: id,
          classId: row.classId,
          reason,
        });
      },
    );
    return this.get(id);
  }

  // ─── Réinscription proposée (module 07) ───

  async promotions(id: string, academicYearId: string): Promise<PromotionProposalDto[]> {
    await this.assertFull(P.manage);
    const row = await this.row(id);
    if (row.status !== 'validated' && row.status !== 'published') {
      throw conflict('INVALID_STATUS', 'Les passages se proposent après la validation officielle.');
    }
    const klass = await this.structure.getClass(row.classId);
    const program = await this.structure.getProgram(klass.programId);
    const levels = [...program.levels].sort((a, b) => a.rank - b.rank);
    const current = levels.findIndex((l) => l.id === klass.levelId);
    const classesOf = async (levelId: string) =>
      (
        await this.structure.listClasses({
          academicYearId,
          programId: klass.programId,
          levelId,
          page: 1,
          pageSize: 100,
          includeArchived: false,
        } as never)
      ).data.map((c) => ({ id: c.id, name: c.name }));
    const cache = new Map<string, { id: string; name: string }[]>();
    const out: PromotionProposalDto[] = [];
    for (const r of await this.repository.results(id)) {
      const target =
        r.decision === 'admitted' || r.decision === 'conditional'
          ? levels[current + 1]
          : r.decision === 'repeat' || r.decision === 'adjourned'
            ? levels[current]
            : undefined;
      if (target && !cache.has(target.id)) cache.set(target.id, await classesOf(target.id));
      out.push({
        studentId: r.studentId,
        matricule: r.student.matricule,
        name: `${r.student.lastName.toUpperCase()} ${r.student.firstName}`,
        decision: r.decision,
        programId: target ? klass.programId : null,
        levelId: target?.id ?? null,
        levelName: target?.name ?? null,
        classes: target ? (cache.get(target.id) ?? []) : [],
      });
    }
    return out;
  }

  // ─── Résultats d'un étudiant (fiche, espace étudiant) ───

  /** Portée : direction (tous les résultats validés), étudiant / parent (publiés, son dossier). */
  async studentScope(studentId: string): Promise<'staff' | 'own'> {
    if (await this.access.hasFull(P.read)) {
      await this.students.assertVisible(studentId, 'results');
      return 'staff';
    }
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentIds(userId, 'results') : [];
    if (!own.includes(studentId)) throw notFound('Étudiant introuvable.');
    return 'own';
  }

  async studentResults(studentId: string): Promise<StudentResultDto[]> {
    const scope = await this.studentScope(studentId);
    const rows = await this.repository.studentResults(
      studentId,
      scope === 'staff' ? ['validated', 'published'] : ['published'],
    );
    const out: StudentResultDto[] = [];
    for (const r of rows) {
      const [dto] = await this.dtos([{ ...r.deliberation, jury: [], _count: { results: 0 } }]);
      const snapshot = r.deliberation.stats as unknown as DeliberationSnapshot | null;
      out.push({
        deliberationId: r.deliberationId,
        resultId: r.id,
        kind: r.deliberation.kind,
        academicYearId: dto!.academicYearId,
        classId: dto!.classId,
        title: dto!.title,
        academicYearName: dto!.academicYearName,
        className: dto!.className,
        periodLabel: dto!.periodLabel,
        session: r.deliberation.session,
        average: num(r.average),
        finalAverage: num(r.finalAverage),
        credits: r.credits,
        creditsEarned: r.creditsEarned,
        rank: r.rank,
        headcount: snapshot?.headcount ?? null,
        decision: r.decision,
        mention: r.mention,
        publishedAt: r.deliberation.publishedAt?.toISOString() ?? null,
        validatedAt: r.deliberation.validatedAt?.toISOString() ?? null,
        canDownloadBulletin:
          r.deliberation.kind === 'period' &&
          (r.deliberation.status === 'published' || scope === 'staff'),
        canDownloadAttestation:
          r.decision === 'admitted' &&
          r.deliberation.kind === 'year' &&
          (r.deliberation.status === 'published' || scope === 'staff'),
      });
    }
    return out;
  }

  // ─── DTO ───

  async dtos(rows: DeliberationRow[]): Promise<DeliberationDto[]> {
    if (rows.length === 0) return [];
    const classes = new Map<string, ClassDto | null>();
    for (const id of new Set(rows.map((r) => r.classId))) {
      classes.set(id, await this.structure.getClass(id).catch(() => null));
    }
    const yearNames = new Map<string, string>();
    for (const id of new Set(rows.map((r) => r.academicYearId))) {
      yearNames.set(id, (await this.years.get(id).catch(() => null))?.name ?? '');
    }
    const structures = new Map<string, ClassStructure | null>();
    for (const [id, klass] of classes) {
      structures.set(id, klass ? await this.curricula.classStructure(klass) : null);
    }
    return rows.map((r) => {
      const snapshot = r.stats as unknown as DeliberationSnapshot | null;
      const periods = snapshot?.structure ?? structures.get(r.classId)?.periods ?? [];
      const period = r.periodIndex ? periods.find((p) => p.index === r.periodIndex) : null;
      return {
        id: r.id,
        academicYearId: r.academicYearId,
        academicYearName: yearNames.get(r.academicYearId) ?? '',
        classId: r.classId,
        className: classes.get(r.classId)?.name ?? '',
        kind: r.kind,
        periodIndex: r.periodIndex,
        periodLabel: period?.label ?? (r.kind === 'year' ? 'Année' : `Période ${r.periodIndex}`),
        session: r.session,
        title: r.title,
        status: r.status,
        meetingAt: r.meetingAt?.toISOString() ?? null,
        location: r.location,
        ruleName: null,
        ruleVersion: r.ruleVersion,
        computedAt: r.computedAt?.toISOString() ?? null,
        validatedAt: r.validatedAt?.toISOString() ?? null,
        publishedAt: r.publishedAt?.toISOString() ?? null,
        reopenCount: r.reopenCount,
        results: r._count.results,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  decisionLabel(decision: DeliberationDecision, sex: 'F' | 'M' | null): string {
    const label = DELIBERATION_DECISION_LABELS[decision];
    return sex === 'F' ? label.replace('(e)', 'e') : sex === 'M' ? label.replace('(e)', '') : label;
  }

  /** Accès au résultat d'un étudiant (documents) : direction, ou l'étudiant pour un résultat publié. */
  async resultFor(resultId: string, staffOnly: boolean) {
    const found = await this.repository.findResult(resultId);
    if (!found) throw notFound('Résultat introuvable.');
    const status = found.deliberation.status;
    if (status !== 'validated' && status !== 'published') {
      throw conflict(
        'NOT_VALIDATED',
        'Les documents se délivrent après la validation officielle de la délibération.',
      );
    }
    if (staffOnly || (await this.access.hasFull(P.read))) {
      await this.assertFull(P.manage);
      await this.row(found.deliberationId);
      return found;
    }
    const scope = await this.studentScope(found.studentId);
    if (scope === 'own' && status !== 'published') throw notFound('Résultat introuvable.');
    return found;
  }

  toIso(d: Date | null): string | null {
    return d ? toIsoDate(d) : null;
  }
}

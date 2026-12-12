import { HttpStatus, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type CareUnitDto,
  type CareUnitInput,
  type CompetencyEvaluationInput,
  type CompetencyFrameworkDto,
  type CompetencyFrameworkInput,
  type CompetencyLevel,
  type LogbookDto,
  type LogbookEntryInput,
  type LogbookReviewInput,
  type RotationAssignInput,
  type RotationPlanDto,
  type RotationPlanInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  toIsoDate,
  todayIso,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { StructureService } from '../academics/structure.service';
import { InternshipsService } from '../internships/internships.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { ClinicalAudit as A, ClinicalPermissions as P } from './clinical.permissions';
import { ClinicalRepository, type FrameworkRow } from './clinical.repository';

type Period = { index: number; startDate: string; endDate: string };

/**
 * Extension santé (module 20, PRD §12) : services hospitaliers et capacités, plans de rotations d'une promotion
 * (affectation proposée puis ajustée), référentiels de compétences et carnet de stage (déclaration par l'étudiant,
 * validation par l'encadreur, niveau d'acquisition). Aucune donnée de patient dans le carnet.
 */
@Injectable()
export class ClinicalService implements OnModuleInit {
  constructor(
    private readonly repository: ClinicalRepository,
    private readonly internships: InternshipsService,
    private readonly students: StudentsService,
    private readonly structure: StructureService,
    private readonly access: TeachersAccess,
    private readonly audit: AuditService,
  ) {}

  /** Le module Stages contrôle un service (existence, partenaire, capacité) par ce contrat. */
  onModuleInit(): void {
    this.internships.registerCareUnitCheck(async (careUnitId, organizationId) => {
      const unit = await this.repository.unit(careUnitId);
      if (!unit) throw notFound('Service introuvable.');
      if (unit.organizationId !== organizationId) {
        throw conflict('UNIT_ELSEWHERE', 'Ce service appartient à un autre terrain de stage.');
      }
      return unit.capacity;
    });
  }

  private has(permission: string): boolean {
    return currentContext().permissions?.has(permission) ?? false;
  }
  private forbidden(message: string): ApiException {
    return new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', message);
  }

  // ─── Services hospitaliers ───

  async units(organizationId?: string): Promise<CareUnitDto[]> {
    const rows = await this.repository.units(organizationId ? { organizationId } : {});
    const today = fromIsoDate(todayIso());
    return Promise.all(
      rows.map(async (u) => ({
        id: u.id,
        organizationId: u.organizationId,
        organizationName: u.organization.name,
        name: u.name,
        capacity: u.capacity,
        notes: u.notes,
        occupancy: await this.internships.unitLoad(u.id, today, today),
      })),
    );
  }

  async createUnit(input: CareUnitInput): Promise<CareUnitDto> {
    await this.internships.partner(input.organizationId);
    const row = await this.repository.createUnit({
      institutionId: currentInstitutionId(),
      organizationId: input.organizationId,
      name: input.name,
      capacity: input.capacity,
      notes: input.notes ?? null,
    });
    await this.audit.log({
      action: A.unitSaved,
      entity: 'care_unit',
      entityId: row.id,
      after: input,
    });
    return (await this.units()).find((u) => u.id === row.id)!;
  }

  async updateUnit(id: string, input: CareUnitInput): Promise<CareUnitDto> {
    const before = await this.repository.unit(id);
    if (!before) throw notFound('Service introuvable.');
    await this.internships.partner(input.organizationId);
    await this.repository.updateUnit(id, {
      organizationId: input.organizationId,
      name: input.name,
      capacity: input.capacity,
      notes: input.notes ?? null,
    });
    await this.audit.log({
      action: A.unitSaved,
      entity: 'care_unit',
      entityId: id,
      before,
      after: input,
    });
    return (await this.units()).find((u) => u.id === id)!;
  }

  async removeUnit(id: string): Promise<void> {
    const unit = await this.repository.unit(id);
    if (!unit) throw notFound('Service introuvable.');
    const today = fromIsoDate(todayIso());
    if ((await this.internships.unitLoad(id, today, new Date('9999-12-31'))) > 0) {
      throw conflict('UNIT_IN_USE', 'Ce service a des stages en cours ou à venir.');
    }
    await this.repository.updateUnit(id, { deletedAt: new Date() });
    await this.audit.log({ action: A.unitRemoved, entity: 'care_unit', entityId: id });
  }

  // ─── Plans de rotations ───

  async plans() {
    const rows = await this.repository.plans();
    return Promise.all(
      rows.map(async (p) => ({
        id: p.id,
        title: p.title,
        classId: p.classId,
        className: (await this.structure.getClass(p.classId)).name,
        status: p.status as 'draft' | 'published',
        periods: (p.periods as Period[]).length,
      })),
    );
  }

  async createPlan(input: RotationPlanInput): Promise<RotationPlanDto> {
    await this.structure.getClass(input.classId);
    const units = await this.repository.units({ id: { in: input.careUnitIds } });
    if (units.length !== new Set(input.careUnitIds).size) throw notFound('Service introuvable.');
    const periods: Period[] = [...input.periods]
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((p, i) => ({ index: i + 1, startDate: p.startDate, endDate: p.endDate }));
    const row = await this.repository.createPlan({
      institutionId: currentInstitutionId(),
      classId: input.classId,
      title: input.title,
      periods,
      careUnitIds: [...new Set(input.careUnitIds)],
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.planSaved,
      entity: 'rotation_plan',
      entityId: row.id,
      after: input,
    });
    return this.plan(row.id);
  }

  private async planRow(id: string) {
    const row = await this.repository.plan(id);
    if (!row) throw notFound('Plan de rotations introuvable.');
    return row;
  }

  async plan(id: string): Promise<RotationPlanDto> {
    const row = await this.planRow(id);
    const periods = row.periods as Period[];
    const [klass, roster, units, cells] = await Promise.all([
      this.structure.getClass(row.classId),
      this.students.classRoster(row.classId),
      this.repository.units({ id: { in: row.careUnitIds } }),
      this.internships.rotationInternships(row.id),
    ]);
    const assignments: Record<string, string> = {};
    for (const c of cells) {
      if (c.careUnitId && c.rotationPeriod)
        assignments[`${c.studentId}:${c.rotationPeriod}`] = c.careUnitId;
    }
    const overloads: RotationPlanDto['overloads'] = [];
    for (const u of units) {
      for (const p of periods) {
        const assigned = await this.internships.unitLoad(
          u.id,
          fromIsoDate(p.startDate),
          fromIsoDate(p.endDate),
        );
        if (assigned > u.capacity) {
          overloads.push({ careUnitId: u.id, period: p.index, assigned, capacity: u.capacity });
        }
      }
    }
    return {
      id: row.id,
      classId: row.classId,
      className: klass.name,
      title: row.title,
      status: row.status as 'draft' | 'published',
      periods,
      careUnits: units.map((u) => ({
        id: u.id,
        name: u.name,
        organizationName: u.organization.name,
        capacity: u.capacity,
      })),
      students: roster.map((s) => ({
        id: s.id,
        matricule: s.matricule,
        firstName: s.firstName,
        lastName: s.lastName,
      })),
      assignments,
      overloads,
    };
  }

  /**
   * Affectation proposée : chaque étudiant tourne sur les services, période après période (décalage d'un service
   * par étudiant), sans dépasser la capacité d'un service (stages des autres plans compris). Un étudiant qu'aucun
   * service ne peut accueillir reste sans affectation : la grille le montre, on l'ajuste à la main.
   */
  async autoAssign(id: string): Promise<RotationPlanDto> {
    const row = await this.planRow(id);
    if (row.status !== 'draft') {
      throw conflict(
        'PLAN_PUBLISHED',
        'Un plan publié ne se recalcule plus ; ajustez les cases à la main.',
      );
    }
    const existing = await this.internships.rotationInternships(id);
    if (existing.some((e) => e.status !== 'planned')) {
      throw conflict(
        'ROTATION_STARTED',
        'Des stages de ce plan ont commencé : ajustez les cases à la main.',
      );
    }
    await this.internships.removePlanned(existing.map((e) => e.id));
    const periods = row.periods as Period[];
    const [roster, units] = await Promise.all([
      this.students.classRoster(row.classId),
      this.repository.units({ id: { in: row.careUnitIds } }),
    ]);
    const ordered = row.careUnitIds
      .map((uid) => units.find((u) => u.id === uid))
      .filter((u): u is NonNullable<typeof u> => !!u);
    if (ordered.length === 0) throw conflict('NO_UNIT', 'Ajoutez au moins un service au plan.');
    const visited = new Map<string, Set<string>>();
    for (const p of periods) {
      const start = fromIsoDate(p.startDate);
      const end = fromIsoDate(p.endDate);
      const load = new Map<string, number>();
      for (const u of ordered) load.set(u.id, await this.internships.unitLoad(u.id, start, end));
      for (const [i, s] of roster.entries()) {
        const seen = visited.get(s.id) ?? new Set<string>();
        const candidates = ordered.map((_, k) => ordered[(i + p.index - 1 + k) % ordered.length]!);
        const pick =
          candidates.find((u) => !seen.has(u.id) && load.get(u.id)! < u.capacity) ??
          candidates.find((u) => load.get(u.id)! < u.capacity);
        if (!pick) continue;
        await this.internships.create(
          {
            studentId: s.id,
            organizationId: pick.organizationId,
            careUnitId: pick.id,
            supervisorId: null,
            tutorId: null,
            title: `${row.title} — période ${p.index} : ${pick.name}`,
            objectives: null,
            startDate: p.startDate,
            endDate: p.endDate,
          },
          { rotationPlanId: id, rotationPeriod: p.index },
        );
        load.set(pick.id, load.get(pick.id)! + 1);
        seen.add(pick.id);
        visited.set(s.id, seen);
      }
    }
    await this.audit.log({
      action: A.planAssigned,
      entity: 'rotation_plan',
      entityId: id,
      after: { auto: true },
    });
    return this.plan(id);
  }

  /** Affectation d'une case (étudiant × période) : service choisi, ou case vidée. */
  async assign(id: string, input: RotationAssignInput): Promise<RotationPlanDto> {
    const row = await this.planRow(id);
    const period = (row.periods as Period[]).find((p) => p.index === input.period);
    if (!period) throw notFound('Période introuvable.');
    if (input.careUnitId && !row.careUnitIds.includes(input.careUnitId)) {
      throw conflict('UNIT_NOT_IN_PLAN', 'Ce service ne fait pas partie du plan.');
    }
    const cells = await this.internships.rotationInternships(id);
    const current = cells.find(
      (c) => c.studentId === input.studentId && c.rotationPeriod === input.period,
    );
    if (current && current.status !== 'planned') {
      throw conflict(
        'ROTATION_STARTED',
        'Ce stage a commencé : modifiez-le depuis la fiche du stage.',
      );
    }
    if (current) await this.internships.removePlanned([current.id]);
    if (input.careUnitId) {
      const unit = await this.repository.unit(input.careUnitId);
      if (!unit) throw notFound('Service introuvable.');
      await this.internships.create(
        {
          studentId: input.studentId,
          organizationId: unit.organizationId,
          careUnitId: unit.id,
          supervisorId: null,
          tutorId: null,
          title: `${row.title} — période ${period.index} : ${unit.name}`,
          objectives: null,
          startDate: period.startDate,
          endDate: period.endDate,
        },
        { rotationPlanId: id, rotationPeriod: period.index },
      );
    }
    await this.audit.log({
      action: A.planAssigned,
      entity: 'rotation_plan',
      entityId: id,
      after: input,
    });
    return this.plan(id);
  }

  async publish(id: string): Promise<RotationPlanDto> {
    await this.planRow(id);
    await this.repository.updatePlan(id, { status: 'published' });
    await this.audit.log({ action: A.planPublished, entity: 'rotation_plan', entityId: id });
    return this.plan(id);
  }

  // ─── Référentiels de compétences ───

  private frameworkDto(row: FrameworkRow): CompetencyFrameworkDto {
    return {
      id: row.id,
      name: row.name,
      programId: row.programId,
      programName: row.program?.name ?? null,
      levelRank: row.levelRank,
      validated: !!row.validatedAt,
      competencies: row.competencies.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        acts: c.acts.map((a) => ({
          id: a.id,
          name: a.name,
          mode: a.mode as 'observe' | 'perform',
          targetCount: a.targetCount,
        })),
      })),
    };
  }

  async frameworks(): Promise<CompetencyFrameworkDto[]> {
    return (await this.repository.frameworks()).map((f) => this.frameworkDto(f));
  }

  async createFramework(input: CompetencyFrameworkInput): Promise<CompetencyFrameworkDto> {
    if (input.programId) {
      const names = await this.structure.programNames([input.programId]);
      if (names.size === 0) throw notFound('Formation introuvable.');
    }
    const id = await this.repository.tx(async (tx) => {
      const created = await this.repository.createFramework(tx, currentInstitutionId(), {
        name: input.name,
        programId: input.programId ?? null,
        levelRank: input.levelRank ?? null,
        competencies: input.competencies,
      });
      await this.audit.log(
        {
          action: A.frameworkSaved,
          entity: 'competency_framework',
          entityId: created,
          after: { name: input.name },
        },
        tx,
      );
      return created;
    });
    return this.frameworkDto((await this.repository.framework(id))!);
  }

  /** Validation par la direction des études : le référentiel n'est plus une simple proposition. */
  async validateFramework(id: string): Promise<CompetencyFrameworkDto> {
    const row = await this.repository.framework(id);
    if (!row) throw notFound('Référentiel introuvable.');
    await this.repository.updateFramework(id, { validatedAt: new Date() });
    await this.audit.log({
      action: A.frameworkValidated,
      entity: 'competency_framework',
      entityId: id,
    });
    return this.frameworkDto((await this.repository.framework(id))!);
  }

  // ─── Carnet de stage ───

  private async context(internshipId: string) {
    if (!this.has(P.declare) && !this.has(P.validate)) {
      throw this.forbidden('Le carnet de stage n’est pas accessible.');
    }
    const { row, roles } = await this.internships.accessOf(internshipId);
    const klass = row.student.enrollments[0]?.academicClass;
    const framework = klass
      ? await this.repository.frameworkFor(klass.programId, klass.level?.rank ?? null)
      : null;
    const reviewAll = this.has(P.validate) && (await this.access.hasFull(P.validate));
    const open = row.status === 'planned' || row.status === 'ongoing' || row.status === 'completed';
    return {
      row,
      framework,
      can: {
        declare:
          roles.student &&
          this.has(P.declare) &&
          (row.status === 'planned' || row.status === 'ongoing'),
        review:
          open &&
          this.has(P.validate) &&
          (reviewAll || roles.manage || roles.supervisor || roles.tutor),
      },
    };
  }

  async logbook(internshipId: string): Promise<LogbookDto> {
    const { row, framework, can } = await this.context(internshipId);
    const [entries, evaluations] = await Promise.all([
      this.repository.entries(internshipId),
      this.repository.evaluations(internshipId),
    ]);
    const latest = new Map<string, (typeof evaluations)[number]>();
    for (const e of evaluations) if (!latest.has(e.competencyId)) latest.set(e.competencyId, e);
    const competencies = (framework?.competencies ?? []).map((c) => {
      const acts = c.acts.map((a) => {
        const mine = entries.filter((e) => e.actId === a.id);
        const sum = (status: string) =>
          mine.filter((e) => e.status === status).reduce((n, e) => n + e.count, 0);
        return {
          id: a.id,
          name: a.name,
          mode: a.mode as 'observe' | 'perform',
          targetCount: a.targetCount,
          validated: sum('validated'),
          pending: sum('declared'),
        };
      });
      const target = acts.reduce((n, a) => n + a.targetCount, 0);
      const done = acts.reduce((n, a) => n + Math.min(a.validated, a.targetCount), 0);
      const ev = latest.get(c.id);
      return {
        id: c.id,
        code: c.code,
        name: c.name,
        level: (ev?.level as CompetencyLevel | undefined) ?? null,
        levelComment: ev?.comment ?? null,
        acts,
        progress: target ? Math.round((done / target) * 100) : 0,
      };
    });
    return {
      internshipId,
      student: {
        id: row.student.id,
        firstName: row.student.firstName,
        lastName: row.student.lastName,
        matricule: row.student.matricule,
      },
      framework: framework ? { id: framework.id, name: framework.name } : null,
      competencies,
      entries: entries.map((e) => ({
        id: e.id,
        actId: e.actId,
        actName: e.act.name,
        date: toIsoDate(e.date),
        mode: e.mode as 'observed' | 'performed',
        count: e.count,
        note: e.note,
        status: e.status as 'declared' | 'validated' | 'rejected',
        reviewComment: e.reviewComment,
        reviewedAt: e.reviewedAt?.toISOString() ?? null,
      })),
      progress: competencies.length
        ? Math.round(competencies.reduce((n, c) => n + c.progress, 0) / competencies.length)
        : 0,
      can,
    };
  }

  async declare(internshipId: string, input: LogbookEntryInput): Promise<LogbookDto> {
    const { row, framework, can } = await this.context(internshipId);
    if (!can.declare) throw this.forbidden('Seul l’étudiant déclare ses actes, pendant son stage.');
    const act = await this.repository.act(input.actId);
    if (!act || !framework || act.competency.frameworkId !== framework.id) {
      throw notFound('Acte introuvable dans votre référentiel.');
    }
    const date = fromIsoDate(input.date);
    if (date < row.startDate || date > row.endDate || input.date > todayIso()) {
      throw conflict('OUT_OF_RANGE', 'La date doit être dans les dates du stage, et passée.');
    }
    await this.repository.tx(async (tx) => {
      const entry = await this.repository.createEntry(tx, {
        institutionId: currentInstitutionId(),
        internshipId,
        studentId: row.studentId,
        actId: input.actId,
        date,
        mode: input.mode,
        count: input.count,
        note: input.note ?? null,
      });
      await this.audit.log(
        { action: A.entryDeclared, entity: 'logbook_entry', entityId: entry.id, after: input },
        tx,
      );
    });
    return this.logbook(internshipId);
  }

  async review(entryId: string, input: LogbookReviewInput): Promise<LogbookDto> {
    const entry = await this.repository.entry(entryId);
    if (!entry) throw notFound('Acte introuvable.');
    const { can } = await this.context(entry.internshipId);
    if (!can.review) throw this.forbidden('Seul l’encadreur du stagiaire valide ses actes.');
    if (entry.status !== 'declared')
      throw conflict('ALREADY_REVIEWED', 'Cet acte a déjà été examiné.');
    await this.repository.tx(async (tx) => {
      await this.repository.updateEntry(tx, entryId, {
        status: input.decision,
        reviewComment: input.comment ?? null,
        reviewedById: currentUserId(),
        reviewedAt: new Date(),
      });
      await this.audit.log(
        {
          action: A.entryReviewed,
          entity: 'logbook_entry',
          entityId: entryId,
          before: { status: entry.status },
          after: input,
        },
        tx,
      );
    });
    return this.logbook(entry.internshipId);
  }

  async evaluateCompetency(
    internshipId: string,
    input: CompetencyEvaluationInput,
  ): Promise<LogbookDto> {
    const { framework, can } = await this.context(internshipId);
    if (!can.review) throw this.forbidden('Seul l’encadreur du stagiaire évalue ses compétences.');
    if (!framework?.competencies.some((c) => c.id === input.competencyId)) {
      throw notFound('Compétence introuvable dans ce référentiel.');
    }
    await this.repository.tx(async (tx) => {
      const ev = await this.repository.addEvaluation(tx, {
        institutionId: currentInstitutionId(),
        internshipId,
        competencyId: input.competencyId,
        level: input.level,
        comment: input.comment ?? null,
        evaluatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.competencyEvaluated,
          entity: 'competency_evaluation',
          entityId: ev.id,
          after: input,
        },
        tx,
      );
    });
    return this.logbook(internshipId);
  }
}

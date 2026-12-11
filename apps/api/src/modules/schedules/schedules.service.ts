import { HttpStatus, Injectable } from '@nestjs/common';
import { addDays, fromZoned, toZoned } from '@educore/shared';
import type {
  CalendarQuery,
  CancelSessionInput,
  CompleteSessionInput,
  EndSeriesInput,
  MoveSessionInput,
  PaginatedResult,
  ScheduleCheckDto,
  ScheduleConflict,
  ScheduleDto,
  ScheduleInput,
  ScheduleListQuery,
  ScheduleSessionDto,
  ScheduleWriteResultDto,
  SeriesInput,
  SessionInput,
} from '@educore/validation';
import type { Prisma, TenantTransactionClient } from '@educore/database';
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
  violatedConstraint,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { StructureService } from '../academics/structure.service';
import { StudentsService } from '../students/students.service';
import { AssignmentsService } from '../teachers/assignments.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { TeachersService, teacherName } from '../teachers/teachers.service';
import {
  detectConflicts,
  occurrence,
  seriesDates,
  type Candidate,
  type ConflictContext,
} from './schedule-conflicts';
import {
  SchedulesAudit as A,
  SchedulesEvents as E,
  SchedulesPermissions as P,
} from './schedules.permissions';
import { SchedulesRepository, type ScheduleRow, type SessionRow } from './schedules.repository';

const OVERLAP_CONSTRAINTS = [
  'schedule_sessions_room_overlap',
  'schedule_sessions_teacher_overlap',
  'schedule_sessions_class_overlap',
  'room_bookings_overlap',
];

/** Plafond d'une série (une année scolaire à raison d'une séance par semaine). */
const MAX_OCCURRENCES = 60;

function scheduleDto(row: ScheduleRow): ScheduleDto {
  return {
    id: row.id,
    classId: row.classId,
    className: row.academicClass.name,
    programId: row.academicClass.programId,
    academicYearId: row.academicYearId,
    academicYearName: row.academicYear.name,
    academicPeriodId: row.academicPeriodId,
    academicPeriodName: row.academicPeriod?.name ?? null,
    name: row.name,
    startDate: toIsoDate(row.startDate),
    endDate: toIsoDate(row.endDate),
    notes: row.notes,
    sessionsCount: row._count.sessions,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

export function sessionDto(row: SessionRow, timeZone: string): ScheduleSessionDto {
  const start = toZoned(row.startsAt, timeZone);
  const end = toZoned(row.endsAt, timeZone);
  return {
    id: row.id,
    scheduleId: row.scheduleId,
    seriesId: row.seriesId,
    assignmentId: row.assignmentId,
    subjectId: row.assignment.subjectId,
    subjectName: row.assignment.subject.name,
    subjectCode: row.assignment.subject.code,
    courseType: row.assignment.courseType,
    teacherId: row.teacherId,
    teacherName: teacherName(row.teacher),
    classId: row.classId,
    className: row.academicClass.name,
    roomId: row.roomId,
    roomName: row.room?.name ?? null,
    date: start.date,
    startTime: start.time,
    endTime: end.time,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    isException: row.isException,
    topic: row.topic,
    cancelReason: row.cancelReason,
    overrideReason: row.overrideReason,
    warnings: (row.warnings as ScheduleConflict[] | null) ?? [],
  };
}

const label = (s: SessionRow) =>
  `${s.assignment.subject.name}, ${s.academicClass.name}, ${teacherName(s.teacher)}`;

interface Plan {
  scheduleId: string;
  assignmentId: string;
  teacherId: string;
  classId: string;
  roomId: string | null;
  candidates: Candidate[];
  overrideReason: string | null;
}

/**
 * Module 10 — emplois du temps : séries hebdomadaires et séances, contrôle des conflits côté serveur (D-39), vues
 * calendrier selon la portée, séance faite → heures à valider du module 09, réservations de salles.
 * Chaque modification émet `schedule.changed` (notifications, module 16).
 */
@Injectable()
export class SchedulesService {
  constructor(
    private readonly repository: SchedulesRepository,
    private readonly structure: StructureService,
    private readonly teachers: TeachersService,
    private readonly assignments: AssignmentsService,
    private readonly access: TeachersAccess,
    private readonly students: StudentsService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  timeZone(): Promise<string> {
    return this.repository.institutionTimeZone(currentInstitutionId());
  }

  // ─── Portée de lecture ───

  /**
   * Classes visibles (null = toutes) et enseignant propre : un droit complet voit tout ; un enseignant voit ses
   * séances et les classes de ses affectations en cours ; un étudiant ou un parent, les classes de ses inscriptions.
   */
  private async scope(): Promise<{ classIds: string[]; teacherId: string | null } | null> {
    if (await this.access.hasFull(P.read)) return null;
    const userId = currentUserId();
    if (!userId) return { classIds: [], teacherId: null };
    const teacherId = await this.access.ownTeacherId(userId);
    const [assigned, own] = await Promise.all([
      teacherId ? this.access.assignedClassIds(userId) : Promise.resolve([]),
      this.students.ownClassIds(userId),
    ]);
    return { classIds: [...new Set([...assigned, ...own])], teacherId };
  }

  private async sessionScope(): Promise<Prisma.ScheduleSessionWhereInput | null> {
    const scope = await this.scope();
    if (!scope) return null;
    const or: Prisma.ScheduleSessionWhereInput[] = [{ classId: { in: scope.classIds } }];
    if (scope.teacherId) or.push({ teacherId: scope.teacherId });
    return { OR: or };
  }

  // ─── Emplois du temps ───

  async list(query: ScheduleListQuery): Promise<PaginatedResult<ScheduleDto>> {
    const scope = await this.scope();
    const where: Prisma.ScheduleWhereInput = {};
    if (scope) where.classId = { in: scope.classIds };
    if (query.classId) where.AND = [{ classId: query.classId }];
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    if (!query.includeArchived) where.archivedAt = null;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { academicClass: { name: { contains: query.q, mode: 'insensitive' } } },
      ];
    }
    const [rows, total] = await this.repository.listSchedules(
      where,
      orderByFrom(
        query.sort,
        ['name', 'startDate', 'createdAt'],
        [{ startDate: 'desc' }, { name: 'asc' }],
      ),
      skipTake(query),
    );
    return paginated(rows.map(scheduleDto), total, query);
  }

  private async schedule(id: string): Promise<ScheduleRow> {
    const row = await this.repository.findSchedule(id);
    if (!row) throw notFound('Emploi du temps introuvable.');
    const scope = await this.scope();
    if (scope && !scope.classIds.includes(row.classId)) {
      throw notFound('Emploi du temps introuvable.');
    }
    return row;
  }

  async get(id: string): Promise<ScheduleDto> {
    return scheduleDto(await this.schedule(id));
  }

  async create(input: ScheduleInput): Promise<ScheduleDto> {
    const klass = await this.structure.getClass(input.classId);
    if (klass.archivedAt) throw conflict('CLASS_ARCHIVED', 'Cette classe est archivée.');
    const year = await this.repository.year(klass.academicYearId);
    if (!year) throw notFound('Année académique introuvable.');
    if (year.status === 'closed') {
      throw conflict(
        'YEAR_CLOSED',
        'L’année académique est clôturée : son emploi du temps est figé.',
      );
    }
    let start = year.startDate;
    let end = year.endDate;
    let periodName: string | null = null;
    if (input.academicPeriodId) {
      const period = await this.repository.period(input.academicPeriodId);
      if (!period || period.academicYearId !== year.id) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Cette période n’appartient pas à l’année de la classe.',
          [{ path: 'academicPeriodId', message: 'Période d’une autre année.' }],
        );
      }
      start = period.startDate;
      end = period.endDate;
      periodName = period.name;
    }
    if (await this.repository.findActiveSchedule(klass.id, input.academicPeriodId ?? null)) {
      throw conflict(
        'SCHEDULE_EXISTS',
        'Cette classe a déjà un emploi du temps pour cette période.',
      );
    }
    const row = await this.repository.createSchedule({
      institutionId: currentInstitutionId(),
      classId: klass.id,
      academicYearId: year.id,
      academicPeriodId: input.academicPeriodId ?? null,
      name: input.name ?? `${klass.name} — ${periodName ?? year.name}`,
      startDate: start,
      endDate: end,
      notes: input.notes ?? null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.scheduleCreated,
      entity: 'schedule',
      entityId: row.id,
      after: input,
    });
    return scheduleDto(row);
  }

  async update(id: string, input: { name?: string | null; notes?: string | null }) {
    await this.schedule(id);
    const row = await this.repository.updateSchedule(id, {
      ...(input.name ? { name: input.name } : {}),
      notes: input.notes ?? null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.scheduleUpdated,
      entity: 'schedule',
      entityId: id,
      after: input,
    });
    return scheduleDto(row);
  }

  async archive(id: string): Promise<ScheduleDto> {
    await this.schedule(id);
    const row = await this.repository.updateSchedule(id, {
      archivedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({ action: A.scheduleArchived, entity: 'schedule', entityId: id });
    return scheduleDto(row);
  }

  // ─── Préparation et contrôle des conflits ───

  /** Affectation en cours de la classe de l'emploi du temps. */
  private async assignmentFor(schedule: ScheduleRow, assignmentId: string) {
    const a = await this.assignments.get(assignmentId);
    if (a.classId !== schedule.classId) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Cette affectation concerne une autre classe.',
        [{ path: 'assignmentId', message: 'Affectation d’une autre classe.' }],
      );
    }
    if (a.endedAt) throw conflict('ASSIGNMENT_ENDED', 'Cette affectation est terminée.');
    return a;
  }

  private async context(plan: Plan, schedule: ScheduleRow): Promise<ConflictContext> {
    const from = new Date(Math.min(...plan.candidates.map((c) => c.startsAt.getTime())));
    const to = new Date(Math.max(...plan.candidates.map((c) => c.endsAt.getTime())));
    const resources = { teacherId: plan.teacherId, classId: plan.classId, roomId: plan.roomId };
    const [
      timeZone,
      existing,
      bookings,
      room,
      headcount,
      availability,
      teacher,
      scheduled,
      assignment,
    ] = await Promise.all([
      this.timeZone(),
      this.repository.overlapping(undefined, from, to, resources),
      plan.roomId
        ? this.repository.bookingsOverlapping(undefined, plan.roomId, from, to)
        : Promise.resolve([]),
      plan.roomId ? this.repository.room(plan.roomId) : Promise.resolve(null),
      this.students.classHeadcount(plan.classId),
      this.teachers.availabilityOf(plan.teacherId),
      this.teachers.nameOf(plan.teacherId),
      this.repository.scheduledMinutes(
        plan.assignmentId,
        plan.candidates.map((c) => c.sessionId).filter((id): id is string => !!id),
      ),
      this.assignments.get(plan.assignmentId),
    ]);
    if (plan.roomId && !room) throw notFound('Salle introuvable.');
    return {
      timeZone,
      schedule: {
        startDate: toIsoDate(schedule.startDate),
        endDate: toIsoDate(schedule.endDate),
        name: schedule.name,
      },
      existing: existing.map((s) => ({
        id: s.id,
        teacherId: s.teacherId,
        classId: s.classId,
        roomId: s.roomId,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        label: label(s),
      })),
      bookings,
      room: room ? { name: room.name, capacity: room.capacity, archived: !!room.archivedAt } : null,
      classHeadcount: headcount,
      className: schedule.academicClass.name,
      teacherName: teacher,
      unavailabilities: availability.unavailabilities.map((u) => ({
        startsAt: new Date(u.startsAt),
        endsAt: new Date(u.endsAt),
        reason: u.reason,
      })),
      availability: availability.slots.map((s) => ({
        weekday: s.weekday,
        startMinute: Number(s.start.slice(0, 2)) * 60 + Number(s.start.slice(3)),
        endMinute: Number(s.end.slice(0, 2)) * 60 + Number(s.end.slice(3)),
      })),
      planned: { hours: assignment.plannedHours, scheduledMinutes: scheduled },
    };
  }

  private async seriesPlan(schedule: ScheduleRow, input: SeriesInput): Promise<Plan> {
    const a = await this.assignmentFor(schedule, input.assignmentId);
    const timeZone = await this.timeZone();
    const scheduleStart = toIsoDate(schedule.startDate);
    const scheduleEnd = toIsoDate(schedule.endDate);
    const from = input.fromDate && input.fromDate > scheduleStart ? input.fromDate : scheduleStart;
    const until = input.untilDate && input.untilDate < scheduleEnd ? input.untilDate : scheduleEnd;
    const dates = seriesDates(from, until, input.weekday, input.interval);
    if (dates.length === 0) {
      throw conflict('EMPTY_SERIES', 'Aucune date ne correspond à ce jour sur la période choisie.');
    }
    if (dates.length > MAX_OCCURRENCES) {
      throw conflict('SERIES_TOO_LONG', `Une série compte ${MAX_OCCURRENCES} séances au plus.`);
    }
    return {
      scheduleId: schedule.id,
      assignmentId: a.id,
      teacherId: a.teacherId,
      classId: a.classId,
      roomId: input.roomId ?? null,
      overrideReason: input.overrideReason ?? null,
      candidates: dates.map((d) => ({
        ...occurrence(d, input.startTime, input.endTime, timeZone),
        teacherId: a.teacherId,
        classId: a.classId,
        roomId: input.roomId ?? null,
      })),
    };
  }

  private async sessionPlan(schedule: ScheduleRow, input: SessionInput): Promise<Plan> {
    const a = await this.assignmentFor(schedule, input.assignmentId);
    const timeZone = await this.timeZone();
    return {
      scheduleId: schedule.id,
      assignmentId: a.id,
      teacherId: a.teacherId,
      classId: a.classId,
      roomId: input.roomId ?? null,
      overrideReason: input.overrideReason ?? null,
      candidates: [
        {
          ...occurrence(input.date, input.startTime, input.endTime, timeZone),
          teacherId: a.teacherId,
          classId: a.classId,
          roomId: input.roomId ?? null,
        },
      ],
    };
  }

  private async conflicts(plan: Plan, schedule: ScheduleRow): Promise<ScheduleConflict[]> {
    return detectConflicts(plan.candidates, await this.context(plan, schedule));
  }

  /**
   * Nouveau contrôle dans la transaction, sous verrou : seules les séances et réservations concurrentes peuvent
   * avoir changé ; elles sont relues avec le client de la transaction (le reste du contexte est repris : dans une
   * transaction, toute lecture doit passer par `tx`, sinon la variable RLS n'est pas posée sur la connexion).
   */
  private async recheck(
    plan: Plan,
    ctx: ConflictContext,
    tx: TenantTransactionClient,
  ): Promise<ScheduleConflict[]> {
    const from = new Date(Math.min(...plan.candidates.map((c) => c.startsAt.getTime())));
    const to = new Date(Math.max(...plan.candidates.map((c) => c.endsAt.getTime())));
    const [existing, bookings] = await Promise.all([
      this.repository.overlapping(tx, from, to, {
        teacherId: plan.teacherId,
        classId: plan.classId,
        roomId: plan.roomId,
      }),
      plan.roomId
        ? this.repository.bookingsOverlapping(tx, plan.roomId, from, to)
        : Promise.resolve([]),
    ]);
    ctx.existing = existing.map((e) => ({
      id: e.id,
      teacherId: e.teacherId,
      classId: e.classId,
      roomId: e.roomId,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      label: label(e),
    }));
    ctx.bookings = bookings;
    return detectConflicts(plan.candidates, ctx);
  }

  /**
   * Règle d'enregistrement : un conflit bloquant refuse (409 SCHEDULE_CONFLICT) ; des avertissements sans motif
   * refusent (409 SCHEDULE_WARNINGS) ; avec un motif, il faut le droit schedules.conflict.override (sinon 403).
   */
  private enforce(
    conflicts: ScheduleConflict[],
    overrideReason: string | null,
  ): ScheduleConflict[] {
    const blocking = conflicts.filter((c) => c.blocking);
    if (blocking.length) {
      throw conflict('SCHEDULE_CONFLICT', blocking[0]!.message, { conflicts: blocking });
    }
    if (conflicts.length === 0) return [];
    const canOverride = currentContext().permissions?.has(P.override) ?? false;
    if (!overrideReason) {
      throw conflict(
        'SCHEDULE_WARNINGS',
        canOverride
          ? 'Des avertissements demandent confirmation : indiquez un motif pour les forcer.'
          : 'Des avertissements empêchent l’enregistrement ; une personne habilitée peut les forcer.',
        { conflicts, canOverride },
      );
    }
    if (!canOverride) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Vous n’avez pas le droit de forcer un avertissement d’emploi du temps.',
      );
    }
    return conflicts;
  }

  async checkSeries(scheduleId: string, input: SeriesInput): Promise<ScheduleCheckDto> {
    const schedule = await this.schedule(scheduleId);
    const plan = await this.seriesPlan(schedule, input);
    return { occurrences: plan.candidates.length, conflicts: await this.conflicts(plan, schedule) };
  }

  async checkSession(scheduleId: string, input: SessionInput): Promise<ScheduleCheckDto> {
    const schedule = await this.schedule(scheduleId);
    const plan = await this.sessionPlan(schedule, input);
    return { occurrences: 1, conflicts: await this.conflicts(plan, schedule) };
  }

  private overlapError(error: unknown): never {
    if (violatedConstraint(error, OVERLAP_CONSTRAINTS)) {
      throw conflict(
        'SCHEDULE_CONFLICT',
        'Ce créneau vient d’être occupé par une autre modification : rechargez le calendrier.',
        { conflicts: [] },
      );
    }
    throw error;
  }

  /** Écriture d'un plan : verrous par ressource, nouveau contrôle dans la transaction, création. */
  private async write(
    schedule: ScheduleRow,
    plan: Plan,
    seriesData: Omit<
      Prisma.ScheduleSeriesUncheckedCreateInput,
      'institutionId' | 'scheduleId'
    > | null,
    topic: string | null,
  ): Promise<ScheduleWriteResultDto> {
    const timeZone = await this.timeZone();
    const ctx = await this.context(plan, schedule);
    const precheck = this.enforce(detectConflicts(plan.candidates, ctx), plan.overrideReason);
    const rows = await this.repository
      .tx(async (tx) => {
        await this.repository.lock(tx, [
          `teacher:${plan.teacherId}`,
          `class:${plan.classId}`,
          ...(plan.roomId ? [`room:${plan.roomId}`] : []),
        ]);
        const warnings = this.enforce(await this.recheck(plan, ctx, tx), plan.overrideReason);
        const series = seriesData
          ? await this.repository.createSeries(tx, {
              ...seriesData,
              institutionId: currentInstitutionId(),
              scheduleId: schedule.id,
            })
          : null;
        const created = await this.repository.createSessions(
          tx,
          plan.candidates.map((c) => ({
            institutionId: currentInstitutionId(),
            scheduleId: schedule.id,
            seriesId: series?.id ?? null,
            assignmentId: plan.assignmentId,
            teacherId: plan.teacherId,
            classId: plan.classId,
            roomId: plan.roomId,
            startsAt: c.startsAt,
            endsAt: c.endsAt,
            topic,
            overrideReason: warnings.length ? plan.overrideReason : null,
            warnings: warnings.length
              ? (warnings.filter(
                  (w) => w.date === c.date || w.kind === 'planned_hours',
                ) as unknown as Prisma.InputJsonValue)
              : undefined,
            createdById: currentUserId(),
          })),
        );
        await this.events.publish(tx, E.changed, {
          change: 'created',
          scheduleId: schedule.id,
          seriesId: series?.id ?? null,
          sessionIds: created.map((s) => s.id),
          classId: plan.classId,
          teacherIds: [plan.teacherId],
        });
        await this.audit.log(
          {
            action: series ? A.seriesCreated : A.sessionCreated,
            entity: series ? 'series' : 'schedule_session',
            entityId: series?.id ?? created[0]?.id,
            after: {
              scheduleId: schedule.id,
              assignmentId: plan.assignmentId,
              roomId: plan.roomId,
              occurrences: created.length,
              ...(seriesData ?? {}),
            },
          },
          tx,
        );
        if (warnings.length) {
          await this.audit.log(
            {
              action: A.conflictOverridden,
              entity: 'schedule_session',
              entityId: created[0]?.id,
              after: { reason: plan.overrideReason, warnings },
            },
            tx,
          );
        }
        return created;
      })
      .catch((e: unknown) => this.overlapError(e));
    return { sessions: rows.map((r) => sessionDto(r, timeZone)), warnings: precheck };
  }

  async addSeries(scheduleId: string, input: SeriesInput): Promise<ScheduleWriteResultDto> {
    const schedule = await this.schedule(scheduleId);
    this.writableSchedule(schedule);
    const plan = await this.seriesPlan(schedule, input);
    return this.write(
      schedule,
      plan,
      {
        assignmentId: plan.assignmentId,
        roomId: plan.roomId,
        weekday: input.weekday,
        startTime: input.startTime,
        endTime: input.endTime,
        fromDate: fromIsoDate(plan.candidates[0]!.date),
        untilDate: fromIsoDate(plan.candidates.at(-1)!.date),
        interval: input.interval,
        createdById: currentUserId(),
      },
      null,
    );
  }

  async addSession(scheduleId: string, input: SessionInput): Promise<ScheduleWriteResultDto> {
    const schedule = await this.schedule(scheduleId);
    this.writableSchedule(schedule);
    const plan = await this.sessionPlan(schedule, input);
    return this.write(schedule, plan, null, input.topic ?? null);
  }

  private writableSchedule(schedule: ScheduleRow): void {
    if (schedule.archivedAt)
      throw conflict('SCHEDULE_ARCHIVED', 'Cet emploi du temps est archivé.');
    if (schedule.academicYear.status === 'closed') {
      throw conflict(
        'YEAR_CLOSED',
        'L’année académique est clôturée : son emploi du temps est figé.',
      );
    }
  }

  // ─── Séances : déplacement, annulation, réalisation ───

  private async session(id: string): Promise<SessionRow> {
    const row = await this.repository.findSession(id);
    if (!row) throw notFound('Séance introuvable.');
    const scope = await this.scope();
    if (scope && !scope.classIds.includes(row.classId) && scope.teacherId !== row.teacherId) {
      throw notFound('Séance introuvable.');
    }
    return row;
  }

  /**
   * Séance sans contrôle de portée, avec l'année de son emploi du temps (contrat public, présences du module 11 :
   * l'appelant applique sa propre règle d'accès).
   */
  async sessionForAttendance(
    id: string,
  ): Promise<(ScheduleSessionDto & { academicYearId: string }) | null> {
    const row = await this.repository.findSession(id);
    if (!row) return null;
    const schedule = await this.repository.findSchedule(row.scheduleId);
    if (!schedule) return null;
    return { ...sessionDto(row, await this.timeZone()), academicYearId: schedule.academicYearId };
  }

  async getSession(id: string): Promise<ScheduleSessionDto> {
    return sessionDto(await this.session(id), await this.timeZone());
  }

  private async movePlan(row: SessionRow, input: MoveSessionInput) {
    if (row.status !== 'planned') {
      throw conflict('SESSION_CLOSED', 'Une séance faite ou annulée ne peut plus être modifiée.');
    }
    const schedule = await this.schedule(row.scheduleId);
    this.writableSchedule(schedule);
    const timeZone = await this.timeZone();
    const start = toZoned(row.startsAt, timeZone);
    const end = toZoned(row.endsAt, timeZone);
    let assignmentId = row.assignmentId;
    let teacherId = row.teacherId;
    if (input.assignmentId && input.assignmentId !== row.assignmentId) {
      const a = await this.assignmentFor(schedule, input.assignmentId);
      if (a.subjectId !== row.assignment.subjectId) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Le remplaçant doit être affecté à la même matière dans cette classe.',
          [{ path: 'assignmentId', message: 'Autre matière.' }],
        );
      }
      assignmentId = a.id;
      teacherId = a.teacherId;
    }
    const date = input.date ?? start.date;
    const startTime = input.startTime ?? start.time;
    const endTime = input.endTime ?? end.time;
    if (startTime >= endTime) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'La fin doit suivre le début.',
        [{ path: 'endTime', message: 'La fin doit suivre le début.' }],
      );
    }
    const roomId = input.roomId === undefined ? row.roomId : input.roomId;
    const plan: Plan = {
      scheduleId: schedule.id,
      assignmentId,
      teacherId,
      classId: row.classId,
      roomId,
      overrideReason: input.overrideReason ?? null,
      candidates: [
        {
          ...occurrence(date, startTime, endTime, timeZone),
          teacherId,
          classId: row.classId,
          roomId,
          sessionId: row.id,
        },
      ],
    };
    return { schedule, plan, timeZone };
  }

  async checkMove(id: string, input: MoveSessionInput): Promise<ScheduleCheckDto> {
    const row = await this.session(id);
    const { schedule, plan } = await this.movePlan(row, input);
    return { occurrences: 1, conflicts: await this.conflicts(plan, schedule) };
  }

  async move(id: string, input: MoveSessionInput): Promise<ScheduleWriteResultDto> {
    const before = await this.session(id);
    const { schedule, plan, timeZone } = await this.movePlan(before, input);
    const ctx = await this.context(plan, schedule);
    const precheck = this.enforce(detectConflicts(plan.candidates, ctx), plan.overrideReason);
    const c = plan.candidates[0]!;
    const row = await this.repository
      .tx(async (tx) => {
        await this.repository.lock(tx, [
          `teacher:${plan.teacherId}`,
          `class:${plan.classId}`,
          ...(plan.roomId ? [`room:${plan.roomId}`] : []),
        ]);
        const warnings = this.enforce(await this.recheck(plan, ctx, tx), plan.overrideReason);
        const updated = await this.repository.updateSession(tx, id, {
          assignmentId: plan.assignmentId,
          teacherId: plan.teacherId,
          roomId: plan.roomId,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          isException: before.seriesId !== null,
          ...(input.topic !== undefined ? { topic: input.topic } : {}),
          overrideReason: warnings.length ? plan.overrideReason : null,
          warnings: warnings.length
            ? (warnings as unknown as Prisma.InputJsonValue)
            : ([] as unknown as Prisma.InputJsonValue),
          updatedById: currentUserId(),
        });
        const change =
          plan.teacherId !== before.teacherId
            ? 'replaced'
            : plan.roomId !== before.roomId &&
                c.startsAt.getTime() === before.startsAt.getTime() &&
                c.endsAt.getTime() === before.endsAt.getTime()
              ? 'room_changed'
              : 'moved';
        const snapshot = sessionDto(before, timeZone);
        await this.events.publish(tx, E.changed, {
          change,
          scheduleId: before.scheduleId,
          sessionIds: [id],
          classId: before.classId,
          teacherIds: [...new Set([before.teacherId, plan.teacherId])],
          before: {
            date: snapshot.date,
            startTime: snapshot.startTime,
            endTime: snapshot.endTime,
            roomId: before.roomId,
            teacherId: before.teacherId,
          },
          after: {
            date: c.date,
            startTime: input.startTime ?? snapshot.startTime,
            endTime: input.endTime ?? snapshot.endTime,
            roomId: plan.roomId,
            teacherId: plan.teacherId,
          },
        });
        await this.audit.log(
          {
            action: A.sessionMoved,
            entity: 'schedule_session',
            entityId: id,
            before: {
              startsAt: before.startsAt,
              endsAt: before.endsAt,
              roomId: before.roomId,
              teacherId: before.teacherId,
            },
            after: {
              startsAt: c.startsAt,
              endsAt: c.endsAt,
              roomId: plan.roomId,
              teacherId: plan.teacherId,
              reason: plan.overrideReason,
            },
          },
          tx,
        );
        return updated;
      })
      .catch((e: unknown) => this.overlapError(e));
    return { sessions: [sessionDto(row, timeZone)], warnings: precheck };
  }

  async cancel(id: string, input: CancelSessionInput): Promise<ScheduleSessionDto> {
    const before = await this.session(id);
    if (before.status !== 'planned') {
      throw conflict('SESSION_CLOSED', 'Une séance faite ou annulée ne peut plus être modifiée.');
    }
    const timeZone = await this.timeZone();
    const row = await this.repository.tx(async (tx) => {
      const updated = await this.repository.updateSession(tx, id, {
        status: 'cancelled',
        cancelReason: input.reason,
        isException: before.seriesId !== null,
        updatedById: currentUserId(),
      });
      const dto = sessionDto(before, timeZone);
      await this.events.publish(tx, E.changed, {
        change: 'cancelled',
        scheduleId: before.scheduleId,
        sessionIds: [id],
        classId: before.classId,
        teacherIds: [before.teacherId],
        before: { date: dto.date, startTime: dto.startTime, endTime: dto.endTime },
        reason: input.reason,
      });
      await this.audit.log(
        { action: A.sessionCancelled, entity: 'schedule_session', entityId: id, after: input },
        tx,
      );
      return updated;
    });
    return sessionDto(row, timeZone);
  }

  /** Annulation des séances prévues d'une série à partir d'une date (fin de série). */
  async endSeries(seriesId: string, input: EndSeriesInput): Promise<{ cancelled: number }> {
    const series = await this.repository.findSeries(seriesId);
    if (!series) throw notFound('Série introuvable.');
    const schedule = await this.schedule(series.scheduleId);
    this.writableSchedule(schedule);
    const from = fromZoned(input.fromDate, '00:00', await this.timeZone());
    const ids = await this.repository.tx(async (tx) => {
      const cancelled = await this.repository.cancelSeriesFrom(
        tx,
        seriesId,
        from,
        input.reason,
        currentUserId(),
      );
      if (from <= series.fromDate) await this.repository.endSeries(tx, seriesId);
      await this.events.publish(tx, E.changed, {
        change: 'cancelled',
        scheduleId: schedule.id,
        seriesId,
        sessionIds: cancelled,
        classId: schedule.classId,
        reason: input.reason,
      });
      await this.audit.log(
        {
          action: A.seriesEnded,
          entity: 'series',
          entityId: seriesId,
          after: { ...input, cancelled: cancelled.length },
        },
        tx,
      );
      return cancelled;
    });
    return { cancelled: ids.length };
  }

  /**
   * Séance faite : par l'enseignant de la séance (policy) ou la direction (droit complet). Seulement une fois
   * commencée. Crée les heures « à valider » du module 09 dans la même transaction.
   */
  async complete(id: string, input: CompleteSessionInput): Promise<ScheduleSessionDto> {
    const row = await this.session(id);
    if (!(await this.access.hasFull(P.complete))) {
      const own = await this.access.ownTeacherId();
      if (own !== row.teacherId) throw notFound('Séance introuvable.');
    }
    if (row.status !== 'planned') {
      throw conflict('SESSION_CLOSED', 'Cette séance est déjà faite ou annulée.');
    }
    if (row.startsAt > new Date()) {
      throw conflict(
        'SESSION_NOT_STARTED',
        'Une séance ne peut être marquée faite qu’une fois commencée.',
      );
    }
    const timeZone = await this.timeZone();
    const updated = await this.repository.tx(async (tx) => {
      const done = await this.repository.updateSession(tx, id, {
        status: 'done',
        completedAt: new Date(),
        completedById: currentUserId(),
        ...(input.topic ? { topic: input.topic } : {}),
        updatedById: currentUserId(),
      });
      await this.assignments.recordSessionHours(tx, {
        assignmentId: row.assignmentId,
        teacherId: row.teacherId,
        sessionId: row.id,
        date: fromIsoDate(toZoned(row.startsAt, timeZone).date),
        minutes: Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60_000),
      });
      await this.events.publish(tx, E.sessionCompleted, {
        sessionId: id,
        assignmentId: row.assignmentId,
        teacherId: row.teacherId,
        classId: row.classId,
      });
      await this.audit.log(
        { action: A.sessionCompleted, entity: 'schedule_session', entityId: id, after: input },
        tx,
      );
      return done;
    });
    return sessionDto(updated, timeZone);
  }

  // ─── Calendrier ───

  async calendar(query: CalendarQuery): Promise<ScheduleSessionDto[]> {
    const timeZone = await this.timeZone();
    const and: Prisma.ScheduleSessionWhereInput[] = [
      {
        startsAt: { lt: fromZoned(addDays(query.to, 1), '00:00', timeZone) },
        endsAt: { gt: fromZoned(query.from, '00:00', timeZone) },
      },
    ];
    const scope = await this.sessionScope();
    if (scope) and.push(scope);
    if (!query.includeCancelled) and.push({ status: { not: 'cancelled' } });
    if (query.scheduleId) and.push({ scheduleId: query.scheduleId });
    if (query.classId) and.push({ classId: query.classId });
    if (query.teacherId) and.push({ teacherId: query.teacherId });
    if (query.roomId) and.push({ roomId: query.roomId });
    if (query.programId) and.push({ academicClass: { programId: query.programId } });
    if (query.studentId) {
      and.push({ classId: { in: await this.students.classIdsOf(query.studentId) } });
    }
    const rows = await this.repository.listSessions({ AND: and });
    return rows.map((r) => sessionDto(r, timeZone));
  }

  /** Calendrier iCalendar (RFC 5545) des séances de la vue demandée. */
  async ical(query: CalendarQuery): Promise<string> {
    const sessions = await this.calendar({ ...query, includeCancelled: true });
    const stamp = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const text = (v: string) =>
      v
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/[,;]/g, (m) => `\\${m}`);
    const now = stamp(new Date().toISOString());
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EDUCORE//Emplois du temps//FR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      ...sessions.flatMap((s) => [
        'BEGIN:VEVENT',
        `UID:${s.id}@educore`,
        `DTSTAMP:${now}`,
        `DTSTART:${stamp(s.startsAt)}`,
        `DTEND:${stamp(s.endsAt)}`,
        `SUMMARY:${text(`${s.subjectName} — ${s.className}`)}`,
        `DESCRIPTION:${text(`${s.teacherName}${s.topic ? `\n${s.topic}` : ''}`)}`,
        ...(s.roomName ? [`LOCATION:${text(s.roomName)}`] : []),
        `STATUS:${s.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ];
    return lines.join('\r\n') + '\r\n';
  }
}

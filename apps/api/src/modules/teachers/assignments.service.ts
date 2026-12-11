import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  AssignmentDto,
  AssignmentInput,
  AssignmentListQuery,
  HoursListQuery,
  PaginatedResult,
  ReviewHoursInput,
  TeacherWorkloadDto,
  TeachingHoursDto,
  TeachingHoursInput,
  UpdateAssignmentInput,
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
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { StructureService } from '../academics/structure.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { TeachersAccess } from './teachers.access';
import {
  TeachersAudit as A,
  TeachersEvents as E,
  TeachersPermissions as P,
} from './teachers.permissions';
import { TeachersRepository, type AssignmentRow, type HoursRow } from './teachers.repository';
import { TeachersService, contractDto, teacherName } from './teachers.service';
import { hourVolume, overtimeHours } from './vacation-calculator';

type Minutes = Map<string, { validated: number; pending: number }>;

function assignmentDto(row: AssignmentRow, minutes: Minutes): AssignmentDto {
  const m = minutes.get(row.id) ?? { validated: 0, pending: 0 };
  return {
    id: row.id,
    teacherId: row.teacherId,
    teacherName: teacherName(row.teacher),
    subjectId: row.subjectId,
    subjectName: row.subject.name,
    subjectCode: row.subject.code,
    classId: row.classId,
    className: row.academicClass.name,
    academicYearId: row.academicYearId,
    academicYearName: row.academicYear.name,
    courseType: row.courseType,
    plannedHours: row.plannedHours,
    notes: row.notes,
    endedAt: row.endedAt?.toISOString() ?? null,
    ...hourVolume(row.plannedHours, m.validated, m.pending),
  };
}

function hoursDto(row: HoursRow, names: Map<string, string>): TeachingHoursDto {
  return {
    id: row.id,
    teacherId: row.teacherId,
    teacherName: teacherName(row.teacher),
    assignmentId: row.assignmentId,
    subjectName: row.assignment.subject.name,
    className: row.assignment.academicClass.name,
    courseType: row.assignment.courseType,
    sessionDate: toIsoDate(row.sessionDate),
    minutes: row.minutes,
    source: row.source as 'manual' | 'schedule',
    status: row.status,
    note: row.note,
    reviewNote: row.reviewNote,
    reviewedByName: row.reviewedById ? (names.get(row.reviewedById) ?? null) : null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    vacationReference: row.vacation?.reference ?? null,
  };
}

/**
 * Affectations pédagogiques (PRD §4.6) et suivi des heures : prévues, faites (validées), restantes et
 * complémentaires. Contrat public pour le module 10 : `recordSessionHours` (séance faite → heures à valider).
 */
@Injectable()
export class AssignmentsService {
  constructor(
    private readonly repository: TeachersRepository,
    private readonly teachers: TeachersService,
    private readonly access: TeachersAccess,
    private readonly structure: StructureService,
    private readonly years: AcademicYearsService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  private async minutes(ids: string[]): Promise<Minutes> {
    const map: Minutes = new Map();
    for (const g of await this.repository.minutesByAssignment(ids)) {
      const entry = map.get(g.assignmentId) ?? { validated: 0, pending: 0 };
      if (g.status === 'validated') entry.validated += g._sum.minutes ?? 0;
      if (g.status === 'pending') entry.pending += g._sum.minutes ?? 0;
      map.set(g.assignmentId, entry);
    }
    return map;
  }

  private async withVolumes(rows: AssignmentRow[]): Promise<AssignmentDto[]> {
    const minutes = await this.minutes(rows.map((r) => r.id));
    return rows.map((r) => assignmentDto(r, minutes));
  }

  async list(query: AssignmentListQuery): Promise<PaginatedResult<AssignmentDto>> {
    const own = await this.access.restriction(P.read);
    const where: Prisma.TeachingAssignmentWhereInput = {};
    if (own) where.teacherId = own === 'none' ? '00000000-0000-0000-0000-000000000000' : own;
    else if (query.teacherId) where.teacherId = query.teacherId;
    if (query.classId) where.classId = query.classId;
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    else if (!query.teacherId && !query.classId) {
      const active = await this.years.resolveActive();
      if (active) where.academicYearId = active.id;
    }
    if (!query.includeEnded) where.endedAt = null;
    if (query.q) {
      where.OR = [
        { subject: { name: { contains: query.q, mode: 'insensitive' } } },
        { academicClass: { name: { contains: query.q, mode: 'insensitive' } } },
        { teacher: { lastName: { contains: query.q, mode: 'insensitive' } } },
        { teacher: { firstName: { contains: query.q, mode: 'insensitive' } } },
      ];
    }
    const [rows, total] = await this.repository.listAssignments(
      where,
      orderByFrom(query.sort, ['createdAt', 'plannedHours', 'courseType'], [{ createdAt: 'asc' }]),
      skipTake(query),
    );
    return paginated(await this.withVolumes(rows), total, query);
  }

  private async assignment(id: string): Promise<AssignmentRow> {
    const row = await this.repository.findAssignment(id);
    if (!row) throw notFound('Affectation introuvable.');
    const own = await this.access.restriction(P.read);
    if (own && own !== row.teacherId) throw notFound('Affectation introuvable.');
    return row;
  }

  async get(id: string): Promise<AssignmentDto> {
    const [dto] = await this.withVolumes([await this.assignment(id)]);
    return dto!;
  }

  private writable(row: { academicYear: { status: string } }): void {
    if (row.academicYear.status === 'closed') {
      throw conflict(
        'YEAR_CLOSED',
        'L’année académique est clôturée : ses affectations sont figées.',
      );
    }
  }

  private async publish(tx: TenantTransactionClient, row: AssignmentRow, change: string) {
    await this.events.publish(tx, E.assignmentChanged, {
      assignmentId: row.id,
      teacherId: row.teacherId,
      classId: row.classId,
      subjectId: row.subjectId,
      change,
    });
  }

  async create(input: AssignmentInput): Promise<AssignmentDto> {
    const teacher = await this.teachers.visible(input.teacherId, P.assignments);
    if (teacher.archivedAt) {
      throw conflict('TEACHER_ARCHIVED', 'Cet enseignant est archivé : restaurez-le d’abord.');
    }
    const [subject, academicClass] = await Promise.all([
      this.structure.usableSubject(input.subjectId),
      this.structure.getClass(input.classId),
    ]);
    if (academicClass.archivedAt) {
      throw conflict('CLASS_ARCHIVED', 'Cette classe est archivée.');
    }
    const year = await this.years.get(academicClass.academicYearId);
    this.writable({ academicYear: year });
    if (
      await this.repository.findActiveAssignment({
        teacherId: teacher.id,
        classId: academicClass.id,
        subjectId: subject.id,
        courseType: input.courseType,
      })
    ) {
      throw conflict(
        'ASSIGNMENT_EXISTS',
        'Cet enseignant a déjà cette matière, dans cette classe, pour ce type d’enseignement.',
      );
    }
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createAssignment(tx, {
        institutionId: currentInstitutionId(),
        teacherId: teacher.id,
        subjectId: subject.id,
        classId: academicClass.id,
        academicYearId: academicClass.academicYearId,
        courseType: input.courseType,
        plannedHours: input.plannedHours,
        notes: input.notes ?? null,
        createdById: currentUserId(),
      });
      await this.publish(tx, created, 'created');
      await this.audit.log(
        {
          action: A.assignmentCreated,
          entity: 'teaching_assignment',
          entityId: created.id,
          after: input,
        },
        tx,
      );
      return created;
    });
    return (await this.withVolumes([row]))[0]!;
  }

  async update(id: string, input: UpdateAssignmentInput): Promise<AssignmentDto> {
    const before = await this.assignment(id);
    this.writable(before);
    if (before.endedAt) throw conflict('ASSIGNMENT_ENDED', 'Cette affectation est terminée.');
    const row = await this.repository.tx(async (tx) => {
      const updated = await this.repository.updateAssignment(tx, id, {
        ...input,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.assignmentUpdated,
          entity: 'teaching_assignment',
          entityId: id,
          before: { plannedHours: before.plannedHours, notes: before.notes },
          after: input,
        },
        tx,
      );
      return updated;
    });
    return (await this.withVolumes([row]))[0]!;
  }

  /** Fin d'affectation : l'enseignant perd l'accès à la classe ; l'historique (heures, notes) est conservé. */
  async end(id: string): Promise<AssignmentDto> {
    const before = await this.assignment(id);
    if (before.endedAt) throw conflict('ASSIGNMENT_ENDED', 'Cette affectation est déjà terminée.');
    const row = await this.repository.tx(async (tx) => {
      const updated = await this.repository.updateAssignment(tx, id, {
        endedAt: new Date(),
        updatedById: currentUserId(),
      });
      await this.publish(tx, updated, 'ended');
      await this.audit.log(
        { action: A.assignmentEnded, entity: 'teaching_assignment', entityId: id },
        tx,
      );
      return updated;
    });
    return (await this.withVolumes([row]))[0]!;
  }

  // ─── Bilan horaire ───

  async workload(teacherId: string, academicYearId?: string): Promise<TeacherWorkloadDto> {
    await this.teachers.visible(teacherId);
    const year = academicYearId
      ? await this.years.get(academicYearId)
      : await this.years.resolveActive();
    if (!year) throw notFound('Aucune année académique active.');
    const [rows] = await this.repository.listAssignments({ teacherId, academicYearId: year.id }, [
      { createdAt: 'asc' },
    ]);
    const assignments = await this.withVolumes(rows);
    const total = assignments.reduce(
      (s, a) => ({
        planned: s.planned + a.planned,
        done: s.done + a.done,
        pending: s.pending + a.pending,
        remaining: s.remaining + a.remaining,
      }),
      { planned: 0, done: 0, pending: 0, remaining: 0 },
    );
    const round = (n: number) => Math.round(n * 100) / 100;
    const today = toIsoDate(new Date());
    const contracts = (await this.teachers.rawContracts(teacherId)).map((c) =>
      contractDto(c, today),
    );
    const current = contracts.find((c) => c.active);
    const serviceHours = current && current.type !== 'adjunct' ? current.annualHours : null;
    const done = round(total.done);
    return {
      academicYearId: year.id,
      academicYearName: year.name,
      assignments,
      total: {
        planned: total.planned,
        done,
        pending: round(total.pending),
        remaining: round(total.remaining),
      },
      serviceHours,
      overtime: overtimeHours(serviceHours, done),
    };
  }

  // ─── Heures réalisées ───

  async listHours(query: HoursListQuery): Promise<PaginatedResult<TeachingHoursDto>> {
    const own = await this.access.restriction(P.read);
    const where: Prisma.TeachingHoursWhereInput = {};
    if (own) where.teacherId = own === 'none' ? '00000000-0000-0000-0000-000000000000' : own;
    else if (query.teacherId) where.teacherId = query.teacherId;
    if (query.assignmentId) where.assignmentId = query.assignmentId;
    if (query.status) where.status = query.status;
    if (query.from || query.to) {
      where.sessionDate = {
        ...(query.from ? { gte: fromIsoDate(query.from) } : {}),
        ...(query.to ? { lte: fromIsoDate(query.to) } : {}),
      };
    }
    const [rows, total] = await this.repository.listHours(
      where,
      orderByFrom(
        query.sort,
        ['sessionDate', 'createdAt', 'minutes', 'status'],
        [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
      ),
      skipTake(query),
    );
    const names = await this.repository.userNames(rows.map((r) => r.reviewedById));
    return paginated(
      rows.map((r) => hoursDto(r, names)),
      total,
      query,
    );
  }

  /**
   * Déclaration d'heures faites. Un enseignant ne déclare que sur ses propres affectations (policy) ; la direction
   * des études (teachers.hours.validate) déclare pour tout enseignant. Les heures restent « à valider ».
   */
  async declareHours(input: TeachingHoursInput): Promise<TeachingHoursDto> {
    const row = await this.assignment(input.assignmentId);
    const ctx = currentContext();
    const isReviewer = ctx.permissions?.has(P.validateHours) ?? false;
    const own = await this.access.ownTeacherId();
    if (!isReviewer && own !== row.teacherId) throw notFound('Affectation introuvable.');
    if (row.endedAt) throw conflict('ASSIGNMENT_ENDED', 'Cette affectation est terminée.');
    this.writable(row);
    if (input.sessionDate > toIsoDate(new Date())) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'On ne déclare pas des heures à venir.',
        [{ path: 'sessionDate', message: 'On ne déclare pas des heures à venir.' }],
      );
    }
    const created = await this.repository.createHours({
      institutionId: currentInstitutionId(),
      teacherId: row.teacherId,
      assignmentId: row.id,
      sessionDate: fromIsoDate(input.sessionDate),
      minutes: input.minutes,
      source: 'manual',
      note: input.note ?? null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.hoursDeclared,
      entity: 'hours',
      entityId: created.id,
      after: input,
    });
    return hoursDto(created, new Map());
  }

  /**
   * Heures d'une séance faite (module 10) : créées « à valider », une seule fois par séance (index unique).
   * Appelé dans la transaction de la séance.
   */
  async recordSessionHours(
    tx: TenantTransactionClient,
    input: {
      assignmentId: string;
      teacherId: string;
      sessionId: string;
      date: Date;
      minutes: number;
    },
  ): Promise<void> {
    const existing = await tx.teachingHours.findFirst({
      where: { scheduleSessionId: input.sessionId, status: { not: 'rejected' } },
      select: { id: true },
    });
    if (existing) return;
    await tx.teachingHours.create({
      data: {
        institutionId: currentInstitutionId(),
        teacherId: input.teacherId,
        assignmentId: input.assignmentId,
        sessionDate: input.date,
        minutes: Math.min(720, Math.max(1, input.minutes)),
        source: 'schedule',
        scheduleSessionId: input.sessionId,
        createdById: currentUserId(),
      },
    });
  }

  /** Validation ou rejet groupé par la direction des études. Une heure traitée est verrouillée. */
  async reviewHours(input: ReviewHoursInput): Promise<{ updated: number }> {
    const rows = await this.repository.findHours(input.ids);
    if (rows.length !== new Set(input.ids).size) throw notFound('Heures introuvables.');
    const closed = rows.filter((r) => r.status !== 'pending');
    if (closed.length) {
      throw conflict('HOURS_ALREADY_REVIEWED', 'Certaines de ces heures ont déjà été traitées.', {
        ids: closed.map((r) => r.id),
      });
    }
    const { count } = await this.repository.reviewHours(input.ids, {
      status: input.decision,
      reviewNote: input.note ?? null,
      reviewedById: currentUserId(),
      reviewedAt: new Date(),
    });
    await this.audit.log({
      action: input.decision === 'validated' ? A.hoursValidated : A.hoursRejected,
      entity: 'hours',
      after: {
        ids: input.ids,
        minutes: rows.reduce((s, r) => s + r.minutes, 0),
        note: input.note ?? null,
      },
    });
    return { updated: count };
  }
}

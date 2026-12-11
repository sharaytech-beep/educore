import { Injectable } from '@nestjs/common';
import type {
  CancelVacationInput,
  PaginatedResult,
  PayVacationInput,
  VacationDto,
  VacationLine,
  VacationListQuery,
  VacationPreviewDto,
  VacationPreviewInput,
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
import { DomainEventsService } from '../../core/events/domain-events.service';
import { NumberingService } from '../institution/numbering.service';
import { TeachersAccess } from './teachers.access';
import {
  TeachersAudit as A,
  TeachersEvents as E,
  TeachersPermissions as P,
} from './teachers.permissions';
import { TeachersRepository, type VacationRow } from './teachers.repository';
import { TeachersService, teacherName } from './teachers.service';
import { computeVacation, type CalcContract } from './vacation-calculator';

function vacationDto(row: VacationRow, names: Map<string, string>): VacationDto {
  return {
    id: row.id,
    reference: row.reference,
    teacherId: row.teacherId,
    teacherName: teacherName(row.teacher),
    periodStart: toIsoDate(row.periodStart),
    periodEnd: toIsoDate(row.periodEnd),
    minutes: row.minutes,
    amount: Number(row.amount),
    lines: row.breakdown as unknown as VacationLine[],
    status: row.status,
    validatedAt: row.validatedAt.toISOString(),
    validatedByName: row.validatedById ? (names.get(row.validatedById) ?? null) : null,
    paidAt: row.paidAt?.toISOString() ?? null,
    paymentReference: row.paymentReference,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    cancelReason: row.cancelReason,
  };
}

/**
 * États de vacation (D-35) : calcul taux × heures validées payables, validation par la direction des études,
 * paiement (référence obligatoire) ou annulation avec motif ; jamais de suppression. Les événements
 * teachers.vacation.* préparent le lien avec la finance (module 14).
 */
@Injectable()
export class VacationsService {
  constructor(
    private readonly repository: TeachersRepository,
    private readonly teachers: TeachersService,
    private readonly access: TeachersAccess,
    private readonly numbering: NumberingService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  async preview(input: VacationPreviewInput): Promise<VacationPreviewDto> {
    const teacher = await this.teachers.visible(input.teacherId, P.validateHours);
    const from = fromIsoDate(input.periodStart);
    const to = fromIsoDate(input.periodEnd);
    const yearIds = await this.repository.yearsWithHoursBetween(teacher.id, from, to);
    const [hours, contracts] = await Promise.all([
      yearIds.length
        ? this.repository.validatedHoursUntil(teacher.id, yearIds, to)
        : Promise.resolve([]),
      this.teachers.rawContracts(teacher.id),
    ]);
    const calc = computeVacation(
      hours.map((h) => {
        const date = toIsoDate(h.sessionDate);
        return {
          id: h.id,
          date,
          minutes: h.minutes,
          academicYearId: h.assignment.academicYearId,
          billed: h.vacationId !== null,
          inPeriod: date >= input.periodStart && date <= input.periodEnd,
        };
      }),
      contracts.map((c): CalcContract => ({
        id: c.id,
        type: c.type,
        startDate: toIsoDate(c.startDate),
        endDate: c.endDate ? toIsoDate(c.endDate) : null,
        hourlyRate: c.hourlyRate === null ? null : Number(c.hourlyRate),
        annualHours: c.annualHours,
      })),
    );
    return {
      teacherId: teacher.id,
      teacherName: teacherName(teacher),
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      ...calc,
    };
  }

  /** Création d'un état validé : recalcul serveur, numéro unique, heures rattachées dans la même transaction. */
  async create(input: VacationPreviewInput): Promise<VacationDto> {
    const calc = await this.preview(input);
    if (calc.billableMinutes === 0 || calc.hoursIds.length === 0) {
      throw conflict(
        'NOTHING_TO_PAY',
        'Aucune heure validée et payable sur cette période pour cet enseignant.',
        { warnings: calc.warnings },
      );
    }
    const row = await this.repository.tx(async (tx) => {
      const reference = await this.numbering.next('vacation', { client: tx });
      const created = await this.repository.createVacation(tx, {
        institutionId: currentInstitutionId(),
        teacherId: calc.teacherId,
        reference,
        periodStart: fromIsoDate(input.periodStart),
        periodEnd: fromIsoDate(input.periodEnd),
        minutes: calc.billableMinutes,
        amount: BigInt(calc.amount),
        breakdown: calc.lines as unknown as Prisma.InputJsonValue,
        validatedById: currentUserId(),
      });
      const { count } = await this.repository.attachHours(tx, created.id, calc.hoursIds);
      if (count !== calc.hoursIds.length) {
        // Un autre état a rattaché une partie de ces heures entre-temps : on annule tout.
        throw conflict(
          'HOURS_ALREADY_BILLED',
          'Une partie de ces heures vient d’être rattachée à un autre état : recalculez.',
        );
      }
      const payload = {
        vacationId: created.id,
        reference,
        teacherId: calc.teacherId,
        amount: calc.amount,
        minutes: calc.billableMinutes,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
      };
      await this.events.publish(tx, E.vacationValidated, payload);
      await this.audit.log(
        { action: A.vacationValidated, entity: 'vacation', entityId: created.id, after: payload },
        tx,
      );
      return created;
    });
    return this.dto(row);
  }

  private async dto(row: VacationRow): Promise<VacationDto> {
    return vacationDto(row, await this.repository.userNames([row.validatedById]));
  }

  async list(query: VacationListQuery): Promise<PaginatedResult<VacationDto>> {
    const own = await this.access.restriction(P.payroll);
    const where: Prisma.TeacherVacationWhereInput = {};
    if (own) where.teacherId = own === 'none' ? '00000000-0000-0000-0000-000000000000' : own;
    else if (query.teacherId) where.teacherId = query.teacherId;
    if (query.status) where.status = query.status;
    if (query.q) {
      where.OR = [
        { reference: { contains: query.q, mode: 'insensitive' } },
        { teacher: { lastName: { contains: query.q, mode: 'insensitive' } } },
        { teacher: { firstName: { contains: query.q, mode: 'insensitive' } } },
      ];
    }
    const [rows, total] = await this.repository.listVacations(
      where,
      orderByFrom(
        query.sort,
        ['validatedAt', 'periodStart', 'amount', 'reference'],
        [{ validatedAt: 'desc' }],
      ),
      skipTake(query),
    );
    const names = await this.repository.userNames(rows.map((r) => r.validatedById));
    return paginated(
      rows.map((r) => vacationDto(r, names)),
      total,
      query,
    );
  }

  private async vacation(id: string): Promise<VacationRow> {
    const row = await this.repository.findVacation(id);
    if (!row) throw notFound('État de vacation introuvable.');
    const own = await this.access.restriction(P.payroll);
    if (own && own !== row.teacherId) throw notFound('État de vacation introuvable.');
    return row;
  }

  async get(id: string): Promise<VacationDto> {
    return this.dto(await this.vacation(id));
  }

  /** Paiement constaté (avant le module 14 : saisi par la comptabilité, référence du virement ou du chèque). */
  async pay(id: string, input: PayVacationInput): Promise<VacationDto> {
    const before = await this.vacation(id);
    const paidAt = input.paidOn ? fromIsoDate(input.paidOn) : new Date();
    await this.repository.tx(async (tx) => {
      const ok = await this.repository.closeVacation(tx, id, {
        status: 'paid',
        paidAt,
        paidById: currentUserId(),
        paymentReference: input.paymentReference,
      });
      if (!ok) throw conflict('VACATION_CLOSED', 'Cet état de vacation est déjà payé ou annulé.');
      const payload = {
        vacationId: id,
        reference: before.reference,
        teacherId: before.teacherId,
        amount: Number(before.amount),
        paymentReference: input.paymentReference,
        paidAt: paidAt.toISOString(),
      };
      await this.events.publish(tx, E.vacationPaid, payload);
      await this.audit.log(
        { action: A.vacationPaid, entity: 'vacation', entityId: id, after: payload },
        tx,
      );
    });
    return this.get(id);
  }

  /** Annulation avec motif : les heures sont détachées et pourront figurer dans un nouvel état. */
  async cancel(id: string, input: CancelVacationInput): Promise<VacationDto> {
    const before = await this.vacation(id);
    await this.repository.tx(async (tx) => {
      const ok = await this.repository.closeVacation(tx, id, {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledById: currentUserId(),
        cancelReason: input.reason,
      });
      if (!ok) throw conflict('VACATION_CLOSED', 'Cet état de vacation est déjà payé ou annulé.');
      await this.repository.detachHours(tx, id);
      const payload = {
        vacationId: id,
        reference: before.reference,
        teacherId: before.teacherId,
        amount: Number(before.amount),
        reason: input.reason,
      };
      await this.events.publish(tx, E.vacationCancelled, payload);
      await this.audit.log(
        { action: A.vacationCancelled, entity: 'vacation', entityId: id, after: payload },
        tx,
      );
    });
    return this.get(id);
  }
}

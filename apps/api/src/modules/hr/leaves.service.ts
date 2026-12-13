import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, type LeaveType } from '@educore/database';
import {
  DEFAULT_LEAVE_TYPES,
  FIXED_PUBLIC_HOLIDAYS,
  LEAVE_STATUS_LABELS,
  type LeaveBalanceDto,
  type LeaveDaysPreviewDto,
  type LeaveDecisionInput,
  type LeaveListQuery,
  type LeaveRequestDto,
  type LeaveRequestInput,
  type LeaveTypeDto,
  type LeaveTypeInput,
  type MyLeavesDto,
  type PaginatedResult,
  type PublicHolidayDto,
  type PublicHolidayInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  paginated,
  skipTake,
  toIsoDate,
  todayIso,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { HrAudit as A, HrEvents as E, HrPermissions as P } from './hr.permissions';
import { HrRepository } from './hr.repository';
import { isOverlap, leaveBalance, workingDays, workingDaysInYear } from './hr.rules';

const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

type LeaveRow = Awaited<ReturnType<HrRepository['employeeLeaves']>>[number];

/** Charge utile de `hr.leave_decided` (abonné : module 16, notification à l'employé). */
export interface LeaveDecidedPayload {
  leaveRequestId: string;
  userId: string | null;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  decision: 'approved' | 'rejected';
  note: string | null;
}

function can(permission: string): boolean {
  return currentContext().permissions?.has(permission) ?? false;
}

function badRequest(code: string, message: string): ApiException {
  return new ApiException(HttpStatus.BAD_REQUEST, code, message);
}

function typeDto(t: LeaveType): LeaveTypeDto {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    annualDays: t.annualDays,
    paid: t.paid,
    requiresDocument: t.requiresDocument,
    archived: t.archivedAt !== null,
  };
}

/**
 * Congés (module 23a) : types et jours fériés paramétrés par l'établissement, décompte en jours ouvrés, solde annuel
 * vérifié sous verrou de l'employé, décision par un autre que le demandeur, notification de la décision.
 */
@Injectable()
export class LeavesService {
  constructor(
    private readonly repository: HrRepository,
    private readonly storage: StorageService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  // ─── Types de congé ───

  /** Types par défaut créés à la première consultation (modifiables ensuite). */
  private async ensureLeaveTypes(): Promise<LeaveType[]> {
    const types = await this.repository.leaveTypes();
    if (types.length > 0) return types;
    const institutionId = currentInstitutionId();
    await this.repository.createLeaveTypes(
      DEFAULT_LEAVE_TYPES.map((t) => ({ ...t, institutionId })),
    );
    return this.repository.leaveTypes();
  }

  async types(): Promise<LeaveTypeDto[]> {
    return (await this.ensureLeaveTypes()).map(typeDto);
  }

  async saveType(
    id: string | null,
    input: LeaveTypeInput & { archived?: boolean },
  ): Promise<LeaveTypeDto> {
    await this.ensureLeaveTypes();
    const data = {
      code: input.code,
      name: input.name,
      annualDays: input.annualDays ?? null,
      paid: input.paid,
      requiresDocument: input.requiresDocument,
    };
    let saved: LeaveType;
    try {
      if (id) {
        const before = await this.repository.findLeaveType(id);
        if (!before) throw notFound('Type de congé introuvable.');
        saved = await this.repository.updateLeaveType(id, {
          ...data,
          ...(input.archived !== undefined
            ? { archivedAt: input.archived ? (before.archivedAt ?? new Date()) : null }
            : {}),
        });
      } else {
        saved = await this.repository.createLeaveType({
          ...data,
          institutionId: currentInstitutionId(),
        });
      }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict('DUPLICATE_LEAVE_TYPE', 'Un type de congé porte déjà ce code.');
      }
      throw error;
    }
    await this.audit.log({
      action: A.leaveTypeSaved,
      entity: 'leave_type',
      entityId: saved.id,
      after: input,
    });
    return typeDto(saved);
  }

  // ─── Jours fériés ───

  async holidays(year: number): Promise<PublicHolidayDto[]> {
    const rows = await this.repository.holidays(
      fromIsoDate(`${year}-01-01`),
      fromIsoDate(`${year}-12-31`),
    );
    return rows.map((h) => ({ id: h.id, date: toIsoDate(h.date), name: h.name }));
  }

  async addHoliday(input: PublicHolidayInput): Promise<PublicHolidayDto> {
    const before = await this.repository.holidays(fromIsoDate(input.date), fromIsoDate(input.date));
    if (before.length > 0) throw conflict('DUPLICATE_HOLIDAY', 'Ce jour est déjà férié.');
    await this.repository.createHolidays([
      {
        institutionId: currentInstitutionId(),
        date: fromIsoDate(input.date),
        name: input.name,
      },
    ]);
    const [created] = await this.repository.holidays(
      fromIsoDate(input.date),
      fromIsoDate(input.date),
    );
    await this.audit.log({
      action: A.holidaySaved,
      entity: 'public_holiday',
      entityId: created!.id,
      after: input,
    });
    return { id: created!.id, date: input.date, name: created!.name };
  }

  /** Ajoute les jours fériés à date fixe de l'année (les fêtes religieuses mobiles se saisissent à la main). */
  async prefillHolidays(year: number): Promise<PublicHolidayDto[]> {
    const institutionId = currentInstitutionId();
    await this.repository.createHolidays(
      FIXED_PUBLIC_HOLIDAYS.map((h) => ({
        institutionId,
        date: fromIsoDate(`${year}-${h.monthDay}`),
        name: h.name,
      })),
    );
    await this.audit.log({
      action: A.holidaySaved,
      entity: 'public_holiday',
      after: { prefill: year },
    });
    return this.holidays(year);
  }

  async removeHoliday(id: string): Promise<void> {
    const holiday = await this.repository.findHoliday(id);
    if (!holiday) throw notFound('Jour férié introuvable.');
    await this.repository.deleteHoliday(id);
    await this.audit.log({
      action: A.holidayRemoved,
      entity: 'public_holiday',
      entityId: id,
      before: { date: toIsoDate(holiday.date), name: holiday.name },
    });
  }

  private async holidaySet(from: string, to: string): Promise<Set<string>> {
    const rows = await this.repository.holidays(fromIsoDate(from), fromIsoDate(to));
    return new Set(rows.map((h) => toIsoDate(h.date)));
  }

  // ─── Soldes ───

  private async balances(employeeId: string, year: number): Promise<LeaveBalanceDto[]> {
    const [types, requests, holidays] = await Promise.all([
      this.ensureLeaveTypes(),
      this.repository.leavesForYear(employeeId, year),
      this.holidaySet(`${year}-01-01`, `${year}-12-31`),
    ]);
    return types
      .filter((t) => t.archivedAt === null)
      .map((t) => {
        const balance = leaveBalance({
          entitlement: t.annualDays,
          year,
          holidays,
          requests: requests
            .filter((r) => r.leaveTypeId === t.id)
            .map((r) => ({
              startDate: toIsoDate(r.startDate),
              endDate: toIsoDate(r.endDate),
              status: r.status,
            })),
        });
        return {
          leaveTypeId: t.id,
          leaveTypeName: t.name,
          year,
          entitlement: t.annualDays,
          ...balance,
        };
      });
  }

  /** Soldes et demandes d'un employé (fiche RH). */
  async employeeOverview(
    employeeId: string,
  ): Promise<{ balances: LeaveBalanceDto[]; requests: LeaveRequestDto[] }> {
    const [balances, rows] = await Promise.all([
      this.balances(employeeId, Number(todayIso().slice(0, 4))),
      this.repository.employeeLeaves(employeeId),
    ]);
    return { balances, requests: await this.toDtos(rows) };
  }

  private async toDtos(rows: LeaveRow[]): Promise<LeaveRequestDto[]> {
    const deciders = await this.repository.userNames([
      ...new Set(rows.map((r) => r.decidedById).filter((id): id is string => !!id)),
    ]);
    const names = new Map(
      deciders.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim() || u.email]),
    );
    const me = currentUserId();
    const approver = can(P.approve);
    const today = todayIso();
    return rows.map((r) => {
      const mine = !!me && r.employee.userId === me;
      const start = toIsoDate(r.startDate);
      return {
        id: r.id,
        employeeId: r.employeeId,
        employeeName: `${r.employee.firstName} ${r.employee.lastName}`,
        employeeNumber: r.employee.employeeNumber,
        leaveTypeId: r.leaveTypeId,
        leaveTypeName: r.leaveType.name,
        startDate: start,
        endDate: toIsoDate(r.endDate),
        days: r.days,
        reason: r.reason,
        hasFile: !!r.fileId,
        status: r.status,
        decidedBy: r.decidedById ? (names.get(r.decidedById) ?? null) : null,
        decidedAt: r.decidedAt?.toISOString() ?? null,
        decisionNote: r.decisionNote,
        createdAt: r.createdAt.toISOString(),
        can: {
          decide: approver && !mine && r.status === 'pending',
          cancel:
            (r.status === 'pending' && (mine || approver)) ||
            (r.status === 'approved' && (approver || (mine && start > today))),
        },
      };
    });
  }

  // ─── Demandes ───

  async list(query: LeaveListQuery): Promise<PaginatedResult<LeaveRequestDto>> {
    const where: Prisma.LeaveRequestWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.to ? { startDate: { lte: fromIsoDate(query.to) } } : {}),
      ...(query.from ? { endDate: { gte: fromIsoDate(query.from) } } : {}),
      ...(query.q
        ? {
            employee: {
              OR: [
                { lastName: { contains: query.q, mode: 'insensitive' } },
                { firstName: { contains: query.q, mode: 'insensitive' } },
                { employeeNumber: { contains: query.q, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listLeaves(where, skip, take);
    return paginated(await this.toDtos(rows), total, query);
  }

  /** Fiche employé reliée au compte connecté. */
  private async myEmployee() {
    const me = currentUserId();
    return me ? this.repository.employeeByUser(me) : null;
  }

  async mine(): Promise<MyLeavesDto> {
    const employee = await this.myEmployee();
    const types = (await this.types()).filter((t) => !t.archived);
    if (!employee) return { employee: null, balances: [], requests: [], types };
    const overview = await this.employeeOverview(employee.id);
    return {
      employee: {
        id: employee.id,
        name: `${employee.firstName} ${employee.lastName}`,
        employeeNumber: employee.employeeNumber,
      },
      ...overview,
      types,
    };
  }

  async preview(startDate: string, endDate: string): Promise<LeaveDaysPreviewDto> {
    if (endDate < startDate) throw badRequest('INVALID_PERIOD', 'La fin doit suivre le début.');
    return workingDays(startDate, endDate, await this.holidaySet(startDate, endDate));
  }

  async request(
    input: LeaveRequestInput,
    upload: UploadedImage | undefined,
  ): Promise<LeaveRequestDto> {
    const employee = await this.myEmployee();
    if (!employee) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NO_EMPLOYEE_PROFILE',
        'Votre compte n’est relié à aucune fiche du personnel : adressez-vous aux ressources humaines.',
      );
    }
    if (employee.status !== 'active') {
      throw badRequest('EMPLOYEE_NOT_ACTIVE', 'Seul un employé en poste peut demander un congé.');
    }
    const type = await this.repository.findLeaveType(input.leaveTypeId);
    if (!type || type.archivedAt) throw notFound('Type de congé introuvable.');
    if (type.requiresDocument && !upload) {
      throw badRequest('DOCUMENT_REQUIRED', `Un justificatif est obligatoire pour : ${type.name}.`);
    }
    const holidays = await this.holidaySet(input.startDate, input.endDate);
    const { days } = workingDays(input.startDate, input.endDate, holidays);
    if (days === 0)
      throw badRequest('NO_WORKING_DAY', 'La période choisie ne compte aucun jour ouvré.');

    const file = upload
      ? await this.storage.saveDocument(upload, {
          purpose: 'leave_request',
          formats: ['pdf', 'jpeg', 'png', 'webp'],
          maxBytes: DOCUMENT_MAX_BYTES,
          encrypt: true,
        })
      : null;

    // Jours fériés de chaque année touchée, lus avant la transaction (une seule connexion pendant le verrou).
    const firstYear = Number(input.startDate.slice(0, 4));
    const lastYear = Number(input.endDate.slice(0, 4));
    const yearHolidays = new Map<number, Set<string>>();
    for (let year = firstYear; year <= lastYear; year += 1) {
      yearHolidays.set(year, await this.holidaySet(`${year}-01-01`, `${year}-12-31`));
    }

    let id: string;
    try {
      id = await this.repository.tx(async (tx) => {
        await this.repository.lockEmployee(tx, employee.id);
        if (type.annualDays !== null) {
          for (let year = firstYear; year <= lastYear; year += 1) {
            const holidaysOfYear = yearHolidays.get(year)!;
            const requests = (await this.repository.leavesForYear(employee.id, year, tx))
              .filter((r) => r.leaveTypeId === type.id)
              .map((r) => ({
                startDate: toIsoDate(r.startDate),
                endDate: toIsoDate(r.endDate),
                status: r.status,
              }));
            const { remaining } = leaveBalance({
              entitlement: type.annualDays,
              requests,
              year,
              holidays: holidaysOfYear,
            });
            const asked = workingDaysInYear(input.startDate, input.endDate, year, holidaysOfYear);
            if (remaining !== null && asked > remaining) {
              throw conflict(
                'INSUFFICIENT_BALANCE',
                `Solde insuffisant pour ${year} : ${Math.max(remaining, 0)} jour(s) restant(s), ${asked} demandé(s).`,
                { year, remaining, asked },
              );
            }
          }
        }
        const created = await this.repository.createLeave(tx, {
          institutionId: currentInstitutionId(),
          employeeId: employee.id,
          leaveTypeId: type.id,
          startDate: fromIsoDate(input.startDate),
          endDate: fromIsoDate(input.endDate),
          days,
          reason: input.reason ?? null,
          fileId: file?.id ?? null,
          createdById: currentUserId(),
        });
        return created.id;
      });
    } catch (error) {
      if (isOverlap(error)) {
        throw conflict(
          'LEAVE_OVERLAP',
          'Vous avez déjà une demande en cours ou accordée sur ces dates.',
        );
      }
      throw error;
    }
    await this.audit.log({
      action: A.leaveRequested,
      entity: 'leave_request',
      entityId: id,
      after: { employeeId: employee.id, ...input, days },
    });
    return this.one(id);
  }

  private async one(id: string): Promise<LeaveRequestDto> {
    const row = await this.repository.findLeave(id);
    if (!row) throw notFound('Demande de congé introuvable.');
    const [dto] = await this.toDtos([row as unknown as LeaveRow]);
    return dto!;
  }

  /** Accès à une demande : les responsables RH, ou l'employé lui-même. */
  private async readable(id: string) {
    const row = await this.repository.findLeave(id);
    const me = currentUserId();
    const mine = !!me && row?.employee.userId === me;
    if (!row || !(mine || can(P.approve) || can(P.read)))
      throw notFound('Demande de congé introuvable.');
    return { row, mine };
  }

  async decide(id: string, input: LeaveDecisionInput): Promise<LeaveRequestDto> {
    const { row, mine } = await this.readable(id);
    if (mine) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'SELF_APPROVAL',
        'Vous ne pouvez pas décider de votre propre demande de congé.',
      );
    }
    if (row.status !== 'pending') {
      throw conflict(
        'LEAVE_ALREADY_DECIDED',
        `Cette demande est déjà « ${LEAVE_STATUS_LABELS[row.status].toLowerCase()} ».`,
      );
    }
    const note = input.note ?? null;
    await this.repository.tx(async (tx) => {
      const current = await this.repository.findLeave(id, tx);
      if (current?.status !== 'pending') {
        throw conflict('LEAVE_ALREADY_DECIDED', 'Cette demande vient d’être traitée.');
      }
      await this.repository.updateLeave(tx, id, {
        status: input.decision,
        decidedById: currentUserId(),
        decidedAt: new Date(),
        decisionNote: note,
      });
      const payload: LeaveDecidedPayload = {
        leaveRequestId: id,
        userId: row.employee.userId,
        firstName: row.employee.firstName,
        lastName: row.employee.lastName,
        email: row.employee.email,
        phone: row.employee.phone,
        leaveType: row.leaveType.name,
        startDate: toIsoDate(row.startDate),
        endDate: toIsoDate(row.endDate),
        days: row.days,
        decision: input.decision,
        note,
      };
      await this.events.publish(tx, E.leaveDecided, payload);
    });
    await this.audit.log({
      action: A.leaveDecided,
      entity: 'leave_request',
      entityId: id,
      before: { status: row.status },
      after: input,
    });
    return this.one(id);
  }

  async cancel(id: string): Promise<LeaveRequestDto> {
    const { row } = await this.readable(id);
    const [dto] = await this.toDtos([row as unknown as LeaveRow]);
    if (!dto!.can.cancel) {
      throw conflict('LEAVE_NOT_CANCELLABLE', 'Cette demande ne peut plus être annulée.');
    }
    await this.repository.tx(async (tx) => {
      await this.repository.updateLeave(tx, id, { status: 'cancelled' });
    });
    await this.audit.log({
      action: A.leaveCancelled,
      entity: 'leave_request',
      entityId: id,
      before: { status: row.status },
    });
    return this.one(id);
  }

  async file(id: string): Promise<StoredFileContent> {
    const { row } = await this.readable(id);
    if (!row.fileId) throw notFound('Justificatif introuvable.');
    const file = await this.storage.read(row.fileId);
    if (!file) throw notFound('Justificatif introuvable.');
    return file;
  }
}

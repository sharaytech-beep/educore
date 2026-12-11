import { HttpStatus, Injectable } from '@nestjs/common';
import type { AcademicPeriod, AcademicYear, TenantTransactionClient } from '@educore/database';
import type {
  AcademicPeriodDto,
  AcademicPeriodInput,
  AcademicYearDto,
  AcademicYearInput,
  AcademicYearOption,
  ListQuery,
  PaginatedResult,
  UpdateAcademicPeriodInput,
  UpdateAcademicYearInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { SessionService } from '../../core/auth/session.service';
import { requireContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  isUniqueViolation,
  notFound,
  paginated,
  skipTake,
  toIsoDate,
  violatedConstraint,
} from './common';
import { AcademicYearsRepository } from './academic-years.repository';
import { InstitutionEvents } from './institution.events';

type YearWithPeriods = AcademicYear & { periods: AcademicPeriod[] };

function periodDto(row: AcademicPeriod): AcademicPeriodDto {
  return {
    id: row.id,
    academicYearId: row.academicYearId,
    name: row.name,
    type: row.type,
    startDate: toIsoDate(row.startDate),
    endDate: toIsoDate(row.endDate),
    sortOrder: row.sortOrder,
  };
}

function yearDto(row: YearWithPeriods): AcademicYearDto {
  return {
    id: row.id,
    name: row.name,
    startDate: toIsoDate(row.startDate),
    endDate: toIsoDate(row.endDate),
    status: row.status,
    isCurrent: row.isCurrent,
    closedAt: row.closedAt?.toISOString() ?? null,
    periods: row.periods.map(periodDto),
  };
}

const YEAR_CONSTRAINTS = [
  'academic_years_no_overlap',
  'academic_years_name_unique',
  'academic_years_one_current',
  'academic_years_dates_check',
] as const;

function yearError(error: unknown): unknown {
  switch (violatedConstraint(error, YEAR_CONSTRAINTS)) {
    case 'academic_years_no_overlap':
      return conflict('ACADEMIC_YEAR_OVERLAP', 'Ces dates chevauchent une autre année académique.');
    case 'academic_years_name_unique':
      return conflict('NAME_TAKEN', 'Une année académique porte déjà ce nom.');
    case 'academic_years_one_current':
      return conflict(
        'CURRENT_YEAR_CONFLICT',
        "Une autre année vient d'être désignée comme courante. Rechargez la page et réessayez.",
      );
    case 'academic_years_dates_check':
      return invalidDates();
    default:
      return isUniqueViolation(error)
        ? conflict('NAME_TAKEN', 'Une année académique porte déjà ce nom.')
        : error;
  }
}

function periodError(error: unknown): unknown {
  if (violatedConstraint(error, ['academic_periods_no_overlap'])) {
    return conflict(
      'PERIOD_OVERLAP',
      'Une autre période du même type couvre déjà une partie de ces dates.',
    );
  }
  if (violatedConstraint(error, ['academic_periods_dates_check'])) return invalidDates();
  return error;
}

function invalidDates(): ApiException {
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'INVALID_DATES',
    'La date de fin doit être postérieure à la date de début.',
  );
}

function closedYear(): ApiException {
  return conflict(
    'ACADEMIC_YEAR_CLOSED',
    'Cette année académique est clôturée : elle est en lecture seule.',
  );
}

/**
 * Années et périodes académiques (PRD module 01, prompt 02).
 * Cycle de vie : en préparation → ouverte → clôturée (lecture seule, rien n'est supprimé).
 * Garanties en base : pas de chevauchement, une seule année courante, périodes du même type disjointes.
 */
@Injectable()
export class AcademicYearsService {
  constructor(
    private readonly repository: AcademicYearsRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListQuery): Promise<PaginatedResult<AcademicYearDto>> {
    const { total, rows } = await this.repository.list({ q: query.q, ...skipTake(query) });
    return paginated(rows.map(yearDto), total, query);
  }

  async get(id: string): Promise<AcademicYearDto> {
    return yearDto(await this.year(id));
  }

  /**
   * Année de travail de la requête : celle choisie dans le header si elle existe dans l'établissement courant,
   * sinon l'année courante. Utilisée par les autres modules (inscriptions, notes, factures…).
   */
  async resolveActive(client?: TenantTransactionClient): Promise<AcademicYear | null> {
    const selected = requireContext().academicYearId;
    if (selected) {
      const row = await this.repository.findPlain(selected, client);
      if (row) return row;
    }
    return this.repository.findCurrent(client);
  }

  /** Année de travail avec ses périodes (tableau de bord), ou null si l'établissement n'en a aucune. */
  async activeWithPeriods(): Promise<AcademicYearDto | null> {
    const active = await this.resolveActive();
    return active ? yearDto(await this.year(active.id)) : null;
  }

  /** Choix proposés dans le header, pour tout membre de l'établissement. */
  async options(): Promise<{ selected: AcademicYearOption | null; years: AcademicYearOption[] }> {
    if (!requireContext().institutionId) return { selected: null, years: [] };
    const [years, active] = await Promise.all([this.repository.options(), this.resolveActive()]);
    return { selected: years.find((y) => y.id === active?.id) ?? null, years };
  }

  async select(academicYearId: string): Promise<AcademicYearOption> {
    currentInstitutionId();
    const row = await this.repository.findPlain(academicYearId);
    if (!row) throw notFound('Année académique introuvable.');
    const sessionId = requireContext().sessionId;
    if (sessionId) await this.sessions.setActiveAcademicYear(sessionId, row.id);
    return { id: row.id, name: row.name, status: row.status, isCurrent: row.isCurrent };
  }

  async create(input: AcademicYearInput): Promise<AcademicYearDto> {
    try {
      const row = await this.repository.tx(async (tx) => {
        const created = await this.repository.create(tx, {
          name: input.name,
          startDate: fromIsoDate(input.startDate),
          endDate: fromIsoDate(input.endDate),
          institutionId: currentInstitutionId(),
          createdById: currentUserId(),
        });
        await this.audit.log(
          {
            action: InstitutionEvents.academicYearCreated,
            entity: 'academic_year',
            entityId: created.id,
            after: input,
          },
          tx,
        );
        return created;
      });
      return this.get(row.id);
    } catch (error) {
      throw yearError(error);
    }
  }

  async update(id: string, input: UpdateAcademicYearInput): Promise<AcademicYearDto> {
    const before = await this.year(id);
    if (before.status === 'closed') throw closedYear();

    const start = input.startDate ?? toIsoDate(before.startDate);
    const end = input.endDate ?? toIsoDate(before.endDate);
    if (end <= start) throw invalidDates();
    const outside = before.periods.filter(
      (p) => toIsoDate(p.startDate) < start || toIsoDate(p.endDate) > end,
    );
    if (outside.length > 0) {
      throw conflict(
        'PERIODS_OUTSIDE_YEAR',
        `Ces dates excluent des périodes existantes (${outside.map((p) => p.name).join(', ')}) : modifiez-les d'abord.`,
      );
    }

    try {
      await this.repository.tx(async (tx) => {
        await this.repository.update(tx, id, {
          ...(input.name !== undefined ? { name: input.name } : {}),
          startDate: fromIsoDate(start),
          endDate: fromIsoDate(end),
          updatedById: currentUserId(),
        });
        await this.audit.log(
          {
            action: InstitutionEvents.academicYearUpdated,
            entity: 'academic_year',
            entityId: id,
            before: {
              name: before.name,
              startDate: toIsoDate(before.startDate),
              endDate: toIsoDate(before.endDate),
            },
            after: input,
          },
          tx,
        );
      });
    } catch (error) {
      throw yearError(error);
    }
    return this.get(id);
  }

  async open(id: string): Promise<AcademicYearDto> {
    const before = await this.year(id);
    if (before.status !== 'preparation') {
      throw conflict('INVALID_STATUS', 'Seule une année en préparation peut être ouverte.');
    }
    await this.transition(id, { status: 'open' }, InstitutionEvents.academicYearOpened, before);
    return this.get(id);
  }

  async setCurrent(id: string): Promise<AcademicYearDto> {
    const before = await this.year(id);
    if (before.status === 'closed') throw closedYear();
    if (before.isCurrent) return yearDto(before);
    try {
      await this.repository.tx(async (tx) => {
        await this.repository.clearCurrent(tx);
        await this.repository.update(tx, id, { isCurrent: true, updatedById: currentUserId() });
        await this.audit.log(
          {
            action: InstitutionEvents.academicYearSetCurrent,
            entity: 'academic_year',
            entityId: id,
          },
          tx,
        );
      });
    } catch (error) {
      throw yearError(error);
    }
    return this.get(id);
  }

  /** Clôture : l'année passe en lecture seule ; aucune donnée n'est supprimée. */
  async close(id: string): Promise<AcademicYearDto> {
    const before = await this.year(id);
    if (before.status === 'closed') return yearDto(before);
    if (before.status !== 'open') {
      throw conflict('INVALID_STATUS', 'Seule une année ouverte peut être clôturée.');
    }
    if (before.isCurrent) {
      throw conflict(
        'CURRENT_YEAR',
        "C'est l'année courante : désignez d'abord la nouvelle année courante, puis clôturez celle-ci.",
      );
    }
    await this.transition(
      id,
      { status: 'closed', closedAt: new Date(), closedById: currentUserId() },
      InstitutionEvents.academicYearClosed,
      before,
    );
    return this.get(id);
  }

  /** Suppression réservée à une année vide, ni courante ni clôturée ; sinon on la clôture. */
  async remove(id: string): Promise<void> {
    const before = await this.year(id);
    if (before.status === 'closed') throw closedYear();
    if (before.isCurrent) {
      throw conflict('CURRENT_YEAR', "L'année courante ne peut pas être supprimée.");
    }
    if (before.periods.length > 0) {
      throw conflict(
        'HAS_LINKED_DATA',
        'Cette année contient des périodes : supprimez-les ou clôturez l’année.',
        { periods: before.periods.length },
      );
    }
    await this.transition(
      id,
      { deletedAt: new Date() },
      InstitutionEvents.academicYearDeleted,
      before,
    );
  }

  // ─── Périodes ───

  async createPeriod(
    academicYearId: string,
    input: AcademicPeriodInput,
  ): Promise<AcademicPeriodDto> {
    const year = await this.year(academicYearId);
    if (year.status === 'closed') throw closedYear();
    this.assertInsideYear(year, input.startDate, input.endDate);
    try {
      return periodDto(
        await this.repository.tx(async (tx) => {
          const row = await this.repository.createPeriod(tx, {
            academicYearId,
            name: input.name,
            type: input.type,
            sortOrder: input.sortOrder,
            startDate: fromIsoDate(input.startDate),
            endDate: fromIsoDate(input.endDate),
            institutionId: currentInstitutionId(),
            createdById: currentUserId(),
          });
          await this.audit.log(
            {
              action: InstitutionEvents.academicPeriodCreated,
              entity: 'academic_period',
              entityId: row.id,
              after: { academicYearId, ...input },
            },
            tx,
          );
          return row;
        }),
      );
    } catch (error) {
      throw periodError(error);
    }
  }

  async updatePeriod(id: string, input: UpdateAcademicPeriodInput): Promise<AcademicPeriodDto> {
    const before = await this.period(id);
    const start = input.startDate ?? toIsoDate(before.startDate);
    const end = input.endDate ?? toIsoDate(before.endDate);
    if (end < start) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INVALID_DATES',
        'La date de fin ne peut pas précéder la date de début.',
      );
    }
    this.assertInsideYear(before.academicYear, start, end);
    try {
      return periodDto(
        await this.repository.tx(async (tx) => {
          const row = await this.repository.updatePeriod(tx, id, {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.type !== undefined ? { type: input.type } : {}),
            ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
            startDate: fromIsoDate(start),
            endDate: fromIsoDate(end),
            updatedById: currentUserId(),
          });
          await this.audit.log(
            {
              action: InstitutionEvents.academicPeriodUpdated,
              entity: 'academic_period',
              entityId: id,
              before: periodDto(before),
              after: input,
            },
            tx,
          );
          return row;
        }),
      );
    } catch (error) {
      throw periodError(error);
    }
  }

  async removePeriod(id: string): Promise<void> {
    const before = await this.period(id);
    await this.repository.tx(async (tx) => {
      await this.repository.updatePeriod(tx, id, {
        deletedAt: new Date(),
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: InstitutionEvents.academicPeriodDeleted,
          entity: 'academic_period',
          entityId: id,
          before: periodDto(before),
        },
        tx,
      );
    });
  }

  // ─── Outils ───

  private async year(id: string): Promise<YearWithPeriods> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Année académique introuvable.');
    return row;
  }

  /** Période modifiable : elle existe et son année n'est pas clôturée. */
  private async period(id: string) {
    const row = await this.repository.findPeriod(id);
    if (!row || row.academicYear.deletedAt) throw notFound('Période introuvable.');
    if (row.academicYear.status === 'closed') throw closedYear();
    return row;
  }

  private assertInsideYear(year: AcademicYear, start: string, end: string): void {
    const yearStart = toIsoDate(year.startDate);
    const yearEnd = toIsoDate(year.endDate);
    if (start < yearStart || end > yearEnd) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'PERIOD_OUTSIDE_YEAR',
        `La période doit être comprise dans l'année académique (du ${formatFr(yearStart)} au ${formatFr(yearEnd)}).`,
      );
    }
  }

  private async transition(
    id: string,
    data: Parameters<AcademicYearsRepository['update']>[2],
    action: string,
    before: AcademicYear,
  ): Promise<void> {
    await this.repository.tx(async (tx) => {
      await this.repository.update(tx, id, { ...data, updatedById: currentUserId() });
      await this.audit.log(
        {
          action,
          entity: 'academic_year',
          entityId: id,
          before: { status: before.status, isCurrent: before.isCurrent },
          after: data,
        },
        tx,
      );
    });
  }
}

function formatFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

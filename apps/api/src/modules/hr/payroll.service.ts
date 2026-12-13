import { HttpStatus, Injectable } from '@nestjs/common';
import {
  PAYROLL_ITEM_KIND_LABELS,
  type PayrollEmployeeDto,
  type PayrollItemInput,
  type PayrollPeriodDto,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { buildWorkbook, sheet } from '../../core/export/xlsx';
import { HrAudit as A } from './hr.permissions';
import { HrRepository } from './hr.repository';
import { monthBounds } from './hr.rules';

const FCFA = '#,##0 "FCFA"';
const BASE_SALARY_LABEL = 'Salaire de base';

function closedError(period: string): ApiException {
  return conflict(
    'PAYROLL_CLOSED',
    `Le mois ${period} est clôturé : il ne peut plus être modifié.`,
  );
}

/**
 * Éléments de rémunération du mois (module 23a) : salaire de base repris des contrats, primes et retenues saisies,
 * clôture puis export Excel pour le logiciel de paie ou le comptable. EDUCORE ne calcule pas le net légal
 * (cotisations, impôt) : le « solde » affiché est indicatif.
 */
@Injectable()
export class PayrollService {
  constructor(
    private readonly repository: HrRepository,
    private readonly audit: AuditService,
  ) {}

  async get(period: string): Promise<PayrollPeriodDto> {
    const row = await this.repository.findPeriod(period);
    if (!row) {
      return {
        period,
        closed: false,
        closedAt: null,
        closedBy: null,
        employees: [],
        totals: { earnings: 0, deductions: 0, balance: 0 },
      };
    }
    const items = await this.repository.periodItems(row.id);
    const byEmployee = new Map<string, PayrollEmployeeDto>();
    for (const item of items) {
      let entry = byEmployee.get(item.employeeId);
      if (!entry) {
        entry = {
          employeeId: item.employeeId,
          employeeNumber: item.employee.employeeNumber,
          name: `${item.employee.lastName} ${item.employee.firstName}`,
          positionTitle: item.employee.position?.title ?? null,
          items: [],
          earnings: 0,
          deductions: 0,
          balance: 0,
        };
        byEmployee.set(item.employeeId, entry);
      }
      entry.items.push({
        id: item.id,
        kind: item.kind,
        label: item.label,
        amount: item.amount,
        fromContract: item.fromContract,
      });
      if (item.kind === 'earning') entry.earnings += item.amount;
      else entry.deductions += item.amount;
      entry.balance = entry.earnings - entry.deductions;
    }
    const employees = [...byEmployee.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const totals = employees.reduce(
      (t, e) => ({
        earnings: t.earnings + e.earnings,
        deductions: t.deductions + e.deductions,
        balance: t.balance + e.balance,
      }),
      { earnings: 0, deductions: 0, balance: 0 },
    );
    const closer = row.closedById
      ? (await this.repository.userNames([row.closedById]))[0]
      : undefined;
    return {
      period,
      closed: row.closedAt !== null,
      closedAt: row.closedAt?.toISOString() ?? null,
      closedBy: closer ? `${closer.firstName} ${closer.lastName}`.trim() || closer.email : null,
      employees,
      totals,
    };
  }

  /** Reprend le salaire brut des contrats en vigueur sur le mois (une fois par employé ; relançable sans doublon). */
  async prepare(period: string): Promise<PayrollPeriodDto & { added: number }> {
    const { first, last } = monthBounds(period);
    const contracts = await this.repository.contractsForMonth(
      fromIsoDate(first),
      fromIsoDate(last),
    );
    const institutionId = currentInstitutionId();
    const added = await this.repository.tx(async (tx) => {
      const row = await this.repository.ensurePeriod(tx, institutionId, period);
      if (row.closed_at) throw closedError(period);
      const done = new Set(
        (await this.repository.contractItemEmployees(tx, row.id)).map((i) => i.employeeId),
      );
      // Un seul contrat par employé et par date ; sur un mois à cheval, le plus élevé est repris.
      const salaries = new Map<string, number>();
      for (const c of contracts) {
        if (done.has(c.employeeId) || !c.grossSalary) continue;
        salaries.set(c.employeeId, Math.max(salaries.get(c.employeeId) ?? 0, c.grossSalary));
      }
      if (salaries.size > 0) {
        await this.repository.createItems(
          tx,
          [...salaries].map(([employeeId, amount]) => ({
            institutionId,
            periodId: row.id,
            employeeId,
            kind: 'earning' as const,
            label: BASE_SALARY_LABEL,
            amount,
            fromContract: true,
            createdById: currentUserId(),
          })),
        );
      }
      return salaries.size;
    });
    await this.audit.log({
      action: A.payrollPrepared,
      entity: 'payroll_period',
      after: { period, added },
    });
    return { ...(await this.get(period)), added };
  }

  async addItem(period: string, input: PayrollItemInput): Promise<PayrollPeriodDto> {
    if (!(await this.repository.findEmployee(input.employeeId)))
      throw notFound('Employé introuvable.');
    const institutionId = currentInstitutionId();
    const id = await this.repository.tx(async (tx) => {
      const row = await this.repository.ensurePeriod(tx, institutionId, period);
      if (row.closed_at) throw closedError(period);
      const item = await this.repository.createItem(tx, {
        institutionId,
        periodId: row.id,
        employeeId: input.employeeId,
        kind: input.kind,
        label: input.label,
        amount: input.amount,
        createdById: currentUserId(),
      });
      return item.id;
    });
    await this.audit.log({
      action: A.payrollItemSaved,
      entity: 'payroll_item',
      entityId: id,
      after: { period, ...input },
    });
    return this.get(period);
  }

  async removeItem(itemId: string): Promise<PayrollPeriodDto> {
    const item = await this.repository.findItem(itemId);
    if (!item) throw notFound('Élément de rémunération introuvable.');
    const period = item.period.period;
    const institutionId = currentInstitutionId();
    await this.repository.tx(async (tx) => {
      const row = await this.repository.ensurePeriod(tx, institutionId, period);
      if (row.closed_at) throw closedError(period);
      await this.repository.softDeleteItem(tx, itemId);
    });
    await this.audit.log({
      action: A.payrollItemRemoved,
      entity: 'payroll_item',
      entityId: itemId,
      before: {
        period,
        kind: item.kind,
        label: item.label,
        amount: item.amount,
        employeeId: item.employeeId,
      },
    });
    return this.get(period);
  }

  async close(period: string): Promise<PayrollPeriodDto> {
    const institutionId = currentInstitutionId();
    const userId = currentUserId();
    if (!userId)
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Connectez-vous.');
    const current = await this.get(period);
    if (current.employees.length === 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'PAYROLL_EMPTY',
        'Aucun élément de rémunération ce mois-ci : préparez le mois avant de le clôturer.',
      );
    }
    await this.repository.tx(async (tx) => {
      const row = await this.repository.ensurePeriod(tx, institutionId, period);
      if (row.closed_at) throw closedError(period);
      await this.repository.closePeriod(tx, row.id, userId);
    });
    await this.audit.log({
      action: A.payrollClosed,
      entity: 'payroll_period',
      after: { period, totals: current.totals },
    });
    return this.get(period);
  }

  /** Classeur : une ligne par employé (synthèse) et une ligne par élément (détail). */
  async export(period: string): Promise<Buffer> {
    const data = await this.get(period);
    const details = data.employees.flatMap((e) => e.items.map((i) => ({ employee: e, item: i })));
    await this.audit.log({
      action: A.payrollExported,
      entity: 'payroll_period',
      after: { period, employees: data.employees.length },
    });
    return buildWorkbook([
      sheet(
        `Synthèse ${period}`,
        [
          { header: 'Matricule', width: 14, value: (e) => e.employeeNumber },
          { header: 'Nom', width: 32, value: (e) => e.name },
          { header: 'Poste', width: 28, value: (e) => e.positionTitle },
          { header: 'Gains', width: 16, value: (e) => e.earnings, format: FCFA },
          { header: 'Retenues', width: 16, value: (e) => e.deductions, format: FCFA },
          { header: 'Gains − retenues', width: 18, value: (e) => e.balance, format: FCFA },
        ],
        data.employees,
      ),
      sheet(
        'Détail',
        [
          { header: 'Matricule', width: 14, value: (r) => r.employee.employeeNumber },
          { header: 'Nom', width: 32, value: (r) => r.employee.name },
          { header: 'Type', width: 12, value: (r) => PAYROLL_ITEM_KIND_LABELS[r.item.kind] },
          { header: 'Libellé', width: 30, value: (r) => r.item.label },
          { header: 'Montant', width: 16, value: (r) => r.item.amount, format: FCFA },
        ],
        details,
      ),
    ]);
  }
}

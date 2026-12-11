import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import type {
  DebtorDto,
  DebtorListQuery,
  PaginatedResult,
  ReminderDto,
  ReminderInput,
  ReminderListQuery,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
  paginated,
  skipTake,
} from '../../core/common';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { runWithContext } from '../../core/context/request-context';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { MAX_EXPORT_ROWS } from '../../core/export/xlsx';
import { CommunicationService } from '../communication/communication.service';
import { StudentsService } from '../students/students.service';
import { FinanceSetupService } from './finance-setup.service';
import { fullName, isoDate, todayIso } from './finance.mapper';
import { FinanceAudit, FinanceEvents } from './finance.permissions';
import { scheduleState } from './finance.rules';
import { reminderDto } from './payments.mapper';
import { PaymentsRepository } from './payments.repository';
import { daysLate, reminderStage } from './payments.rules';

interface OverdueLine {
  installmentId: string;
  invoiceId: string;
  invoiceNumber: string | null;
  dueDate: string;
  remaining: bigint;
  daysLate: number;
}

interface DebtorFacts {
  studentId: string;
  studentName: string;
  matricule: string;
  programId: string | null;
  programName: string | null;
  academicYearIds: Set<string>;
  invoices: number;
  balance: bigint;
  overdue: OverdueLine[];
}

/**
 * Impayés (module 15, D-68) : débiteurs (reste dû, échéances dépassées, jours de retard), relances manuelles et
 * automatiques avec historique, constat des retards (événement finance.payment_overdue, une fois par échéance).
 * La tâche périodique tourne dans l'API (Redis n'est pas encore déployé, D-24) ; plusieurs instances ne relancent
 * jamais deux fois grâce aux contraintes d'unicité (échéance, palier).
 */
@Injectable()
export class DebtsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DebtsService.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<number>;

  constructor(
    private readonly repository: PaymentsRepository,
    private readonly setup: FinanceSetupService,
    private readonly students: StudentsService,
    private readonly communication: CommunicationService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.FINANCE_JOBS_MS <= 0) return;
    const tick = () => void this.runDaily().catch((e: unknown) => this.logger.error(String(e)));
    setTimeout(tick, 30_000).unref();
    this.timer = setInterval(tick, this.env.FINANCE_JOBS_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // ─── Débiteurs ───

  private async facts(where: Prisma.InvoiceWhereInput, today: string): Promise<DebtorFacts[]> {
    const rows = await this.repository.openInvoicesWithStudents(where);
    const byStudent = new Map<string, DebtorFacts>();
    for (const r of rows) {
      const balance = r.total - r.paidAmount - r.creditedAmount;
      if (balance <= 0n) continue;
      const states = scheduleState(
        r.installments.map((i) => ({ amount: i.amount, dueDate: isoDate(i.dueDate) })),
        r.paidAmount,
        r.creditedAmount,
        today,
      );
      let f = byStudent.get(r.studentId);
      if (!f) {
        f = {
          studentId: r.studentId,
          studentName: fullName(r.student),
          matricule: r.student.matricule,
          programId: (r.enrollment?.program ?? r.student.enrollments[0]?.program)?.id ?? null,
          programName: (r.enrollment?.program ?? r.student.enrollments[0]?.program)?.name ?? null,
          academicYearIds: new Set(),
          invoices: 0,
          balance: 0n,
          overdue: [],
        };
        byStudent.set(r.studentId, f);
      }
      if (r.academicYearId) f.academicYearIds.add(r.academicYearId);
      f.programId ??= r.enrollment?.program.id ?? null;
      f.programName ??= r.enrollment?.program.name ?? null;
      f.invoices += 1;
      f.balance += balance;
      r.installments.forEach((inst, k) => {
        const s = states[k]!;
        if (!s.overdue) return;
        const due = isoDate(inst.dueDate);
        f.overdue.push({
          installmentId: inst.id,
          invoiceId: r.id,
          invoiceNumber: r.number,
          dueDate: due,
          remaining: s.remaining,
          daysLate: daysLate(due, today),
        });
      });
    }
    return [...byStudent.values()];
  }

  private async debtorRows(query: DebtorListQuery): Promise<DebtorDto[]> {
    const today = todayIso();
    const where: Prisma.InvoiceWhereInput = {};
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    let facts = await this.facts(where, today);
    if (query.programId) facts = facts.filter((f) => f.programId === query.programId);
    if (query.overdueOnly) facts = facts.filter((f) => f.overdue.length > 0);
    if (query.minDaysLate !== undefined) {
      facts = facts.filter(
        (f) => Math.max(0, ...f.overdue.map((o) => o.daysLate)) >= query.minDaysLate!,
      );
    }
    if (query.q) {
      const q = query.q.trim().toLowerCase();
      facts = facts.filter(
        (f) => f.studentName.toLowerCase().includes(q) || f.matricule.toLowerCase().includes(q),
      );
    }
    const stats = new Map(
      (await this.repository.reminderStats(facts.map((f) => f.studentId))).map((s) => [
        s.studentId,
        s,
      ]),
    );
    const rows = facts.map((f) => {
      const oldest = f.overdue.reduce<string | null>(
        (m, o) => (m === null || o.dueDate < m ? o.dueDate : m),
        null,
      );
      const stat = stats.get(f.studentId);
      return {
        id: f.studentId,
        studentId: f.studentId,
        studentName: f.studentName,
        matricule: f.matricule,
        programName: f.programName,
        invoices: f.invoices,
        balance: Number(f.balance),
        overdueAmount: Number(f.overdue.reduce((s, o) => s + o.remaining, 0n)),
        oldestDueDate: oldest,
        daysLate: oldest ? daysLate(oldest, today) : 0,
        lastReminderAt: stat?._max.sentAt?.toISOString() ?? null,
        reminders: stat?._count._all ?? 0,
      };
    });
    const sortKey = query.sort ?? '-daysLate';
    const sign = sortKey.startsWith('-') ? -1 : 1;
    const field = sortKey.replace(/^-/, '');
    const key = (r: DebtorDto): number | string =>
      field === 'balance'
        ? r.balance
        : field === 'overdueAmount'
          ? r.overdueAmount
          : field === 'studentName'
            ? r.studentName
            : r.daysLate;
    return rows.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      const c = typeof ka === 'string' ? ka.localeCompare(kb as string) : ka - (kb as number);
      return c * sign || b.balance - a.balance || a.studentName.localeCompare(b.studentName);
    });
  }

  async debtors(query: DebtorListQuery): Promise<PaginatedResult<DebtorDto>> {
    const rows = await this.debtorRows(query);
    const { skip, take } = skipTake(query);
    return paginated(rows.slice(skip, skip + take), rows.length, query);
  }

  async exportDebtors(query: DebtorListQuery): Promise<DebtorDto[]> {
    return (await this.debtorRows(query)).slice(0, MAX_EXPORT_ROWS);
  }

  // ─── Relances ───

  async reminders(query: ReminderListQuery): Promise<PaginatedResult<ReminderDto>> {
    const and: Prisma.PaymentReminderWhereInput[] = [];
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.kind) and.push({ kind: query.kind });
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.reminders({ AND: and }, skip, take);
    const names = await this.repository.userNames(rows.map((r) => r.sentById));
    return paginated(
      rows.map((r) => reminderDto(r, names)),
      total,
      query,
    );
  }

  /** Relance manuelle d'un ou plusieurs débiteurs. */
  async sendManual(input: ReminderInput): Promise<{ sent: number; skipped: number }> {
    for (const id of input.studentIds) await this.students.assertVisible(id);
    const facts = (await this.facts({ studentId: { in: input.studentIds } }, todayIso())).filter(
      (f) => f.balance > 0n,
    );
    let sent = 0;
    for (const f of facts) {
      const due = f.overdue.reduce((s, o) => s + o.remaining, 0n);
      const text =
        input.message ??
        `Votre compte présente un reste dû de ${formatFcfa(f.balance)}` +
          (due > 0n ? `, dont ${formatFcfa(due)} d’échéances dépassées` : '') +
          '. Merci de régulariser votre situation auprès du service financier.';
      const row = await this.remind(
        {
          institutionId: currentInstitutionId(),
          studentId: f.studentId,
          kind: 'manual',
          amountDue: f.balance,
          message: text,
          sentById: currentUserId(),
        },
        {
          solde: f.balance,
          echu: due,
          echeances: overdueList(f.overdue),
          message:
            input.message ?? 'Merci de régulariser votre situation auprès du service financier.',
        },
      );
      if (!row) continue;
      await this.audit.log({
        action: FinanceAudit.reminderSent,
        entity: 'reminder',
        entityId: row.id,
        after: { studentId: f.studentId, amountDue: f.balance.toString() },
      });
      sent += 1;
    }
    return { sent, skipped: input.studentIds.length - sent };
  }

  /**
   * Relance envoyée par le module 16 (`finance.payment_reminder`, obligatoire) : étudiant et tuteurs autorisés à voir
   * les finances, sur les canaux actifs de l'établissement. Envoi et inscription de la relance (historique en ajout
   * seul) dans une même transaction : une relance déjà inscrite pour ce palier (contrainte d'unicité, autre instance)
   * annule tout et renvoie null.
   */
  private async remind(
    data: Omit<Prisma.PaymentReminderUncheckedCreateInput, 'id' | 'channels' | 'recipients'>,
    values: { solde: bigint; echu: bigint; echeances: string; message: string },
  ): Promise<{ id: string } | null> {
    const id = randomUUID();
    try {
      return await this.repository.tx(async (tx) => {
        const result = await this.communication.dispatch(tx, {
          eventKey: 'finance.payment_reminder',
          recipients: await this.communication.studentRecipients(tx, [data.studentId], 'finance'),
          values: {
            solde: formatFcfa(values.solde, { withUnit: false }),
            echu: formatFcfa(values.echu, { withUnit: false }),
            echeances: values.echeances,
            message: values.message,
          },
          // Portail étudiant (module 17) : le lien vers « Mes finances » sera ajouté avec l'écran.
          link: null,
          sourceId: id,
        });
        return this.repository.createReminderIn(tx, {
          ...data,
          id,
          channels: result.channels,
          recipients: result.reached,
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  // ─── Tâche périodique : retards et relances automatiques ───

  /** Parcourt les établissements ayant des échéances passées ; renvoie le nombre de relances envoyées. */
  runDaily(): Promise<number> {
    this.running ??= this.process().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async process(): Promise<number> {
    const today = todayIso();
    let sent = 0;
    for (const institutionId of await this.repository.institutionsWithDue(today)) {
      try {
        sent += await runWithContext({ institutionId }, () => this.processInstitution(today));
      } catch (error) {
        this.logger.error(`Relances de l’établissement ${institutionId} : ${String(error)}`);
      }
    }
    return sent;
  }

  /** Un établissement (contexte déjà posé) : constat des retards, puis relances aux paliers. */
  async processInstitution(today = todayIso()): Promise<number> {
    const facts = (await this.facts({}, today)).filter((f) => f.overdue.length > 0);
    const lines = facts.flatMap((f) =>
      f.overdue.map((o) => ({ ...o, studentId: f.studentId, balance: f.balance })),
    );
    const noticed = new Set(
      (await this.repository.noticedInstallments(lines.map((l) => l.installmentId))).map(
        (n) => n.installmentId,
      ),
    );
    for (const line of lines.filter((l) => !noticed.has(l.installmentId))) {
      await this.repository.tx(async (tx) => {
        const created = await this.repository.createNotice(tx, {
          institutionId: currentInstitutionId(),
          installmentId: line.installmentId,
          invoiceId: line.invoiceId,
          studentId: line.studentId,
          remaining: line.remaining,
        });
        if (created) {
          await this.events.publish(tx, FinanceEvents.paymentOverdue, {
            studentId: line.studentId,
            invoiceId: line.invoiceId,
            invoiceNumber: line.invoiceNumber,
            installmentId: line.installmentId,
            dueDate: line.dueDate,
            remaining: line.remaining.toString(),
            daysLate: line.daysLate,
          });
        }
      });
    }

    const settings = await this.setup.settings();
    if (!settings.remindersEnabled || settings.reminderDays.length === 0) return 0;
    const sentStages = await this.repository.sentStages(lines.map((l) => l.installmentId));
    const byInstallment = new Map<string, number[]>();
    for (const s of sentStages) {
      if (!s.installmentId || s.stage === null) continue;
      byInstallment.set(s.installmentId, [...(byInstallment.get(s.installmentId) ?? []), s.stage]);
    }
    let sent = 0;
    for (const line of lines) {
      const stage = reminderStage(
        line.daysLate,
        settings.reminderDays,
        byInstallment.get(line.installmentId) ?? [],
      );
      if (stage === null) continue;
      const text =
        `L’échéance du ${line.dueDate.split('-').reverse().join('/')} de la facture ${line.invoiceNumber ?? ''} ` +
        `n’est pas réglée : ${formatFcfa(line.remaining)} restent dus (${line.daysLate} jours de retard). ` +
        'Merci de régulariser votre situation auprès du service financier.';
      const row = await this.remind(
        {
          institutionId: currentInstitutionId(),
          studentId: line.studentId,
          invoiceId: line.invoiceId,
          installmentId: line.installmentId,
          kind: 'automatic',
          stage,
          amountDue: line.remaining,
          message: text,
        },
        {
          solde: line.balance,
          echu: line.remaining,
          echeances: overdueList([line]),
          message: 'Merci de régulariser votre situation auprès du service financier.',
        },
      );
      if (!row) continue;
      sent += 1;
    }
    return sent;
  }
}

/** « FAC-2026-000009 du 30/11/2026, … » pour la variable {{echeances}}. */
function overdueList(lines: { invoiceNumber: string | null; dueDate: string }[]): string {
  return lines
    .map((l) => `${l.invoiceNumber ?? 'facture'} du ${l.dueDate.split('-').reverse().join('/')}`)
    .join(', ');
}

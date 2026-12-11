import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CASH_TRANSACTION_KIND_LABELS,
  type CashExpenseInput,
  type CashRegisterDto,
  type CashRegisterInput,
  type CashSessionDetail,
  type CashSessionDto,
  type CashSessionListQuery,
  type CloseCashSessionInput,
  type OpenCashSessionInput,
  type PaginatedResult,
} from '@educore/validation';
import { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';
import { NumberingService } from '../institution/numbering.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { FinanceAudit, FinancePermissions as P } from './finance.permissions';
import { sessionDetail, sessionDto } from './payments.mapper';
import { PaymentsRepository, type SessionRow } from './payments.repository';
import { expectedCash } from './payments.rules';
import type { CashJournalPdfData } from './payments.templates';

/**
 * Caisse (module 15, D-66) : caisses (guichets), sessions ouvertes avec un fond, recettes en espèces liées aux
 * paiements, dépenses autorisées, clôture avec comptage et écart, journal PDF. Une session ouverte par caisse et
 * par caissier ; une session clôturée est figée (déclencheur).
 */
@Injectable()
export class CashService {
  constructor(
    private readonly repository: PaymentsRepository,
    private readonly numbering: NumberingService,
    private readonly documents: DocumentsService,
    private readonly access: TeachersAccess,
    private readonly audit: AuditService,
  ) {}

  // ─── Caisses ───

  async registers(): Promise<CashRegisterDto[]> {
    const rows = await this.repository.registers();
    const names = await this.repository.userNames(
      rows.flatMap((r) => r.sessions.map((s) => s.openedById)),
    );
    return rows.map((r) => {
      const open = r.sessions[0];
      return {
        id: r.id,
        name: r.name,
        campusId: r.campusId,
        campusName: r.campus?.name ?? null,
        archived: !!r.archivedAt,
        openSession: open
          ? {
              id: open.id,
              openedBy: names.get(open.openedById) ?? null,
              openedAt: open.openedAt.toISOString(),
            }
          : null,
      };
    });
  }

  private async checkCampus(campusId: string | null | undefined): Promise<void> {
    if (campusId && !(await this.repository.campus(campusId))) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Campus introuvable.', {
        fields: { campusId: 'Campus introuvable.' },
      });
    }
  }

  async createRegister(input: CashRegisterInput): Promise<CashRegisterDto[]> {
    await this.checkCampus(input.campusId);
    await this.repository.tx(async (tx) => {
      const row = await this.repository
        .createRegister(tx, {
          institutionId: currentInstitutionId(),
          name: input.name,
          campusId: input.campusId ?? null,
          createdById: currentUserId(),
        })
        .catch(duplicate);
      await this.audit.log(
        {
          action: FinanceAudit.cashRegisterCreated,
          entity: 'cash_register',
          entityId: row.id,
          after: input,
        },
        tx,
      );
    });
    return this.registers();
  }

  async updateRegister(id: string, input: CashRegisterInput): Promise<CashRegisterDto[]> {
    const row = await this.repository.findRegister(id);
    if (!row) throw notFound('Caisse introuvable.');
    await this.checkCampus(input.campusId);
    await this.repository.tx(async (tx) => {
      if (input.archived && !row.archivedAt) {
        const open = await tx.cashSession.findFirst({ where: { registerId: id, status: 'open' } });
        if (open)
          throw conflict(
            'CASH_SESSION_OPEN',
            'Clôturez la session ouverte avant d’archiver la caisse.',
          );
      }
      await this.repository
        .updateRegister(tx, id, {
          name: input.name,
          campusId: input.campusId ?? null,
          archivedAt: input.archived ? (row.archivedAt ?? new Date()) : null,
        })
        .catch(duplicate);
      await this.audit.log(
        {
          action: FinanceAudit.cashRegisterUpdated,
          entity: 'cash_register',
          entityId: id,
          before: { name: row.name, archived: !!row.archivedAt },
          after: input,
        },
        tx,
      );
    });
    return this.registers();
  }

  // ─── Sessions ───

  async sessions(query: CashSessionListQuery): Promise<PaginatedResult<CashSessionDto>> {
    const supervise = await this.access.hasFull(P.cashSupervise);
    const and: Prisma.CashSessionWhereInput[] = [];
    if (!supervise) and.push({ openedById: currentUserId() ?? '' });
    if (query.registerId) and.push({ registerId: query.registerId });
    if (query.status) and.push({ status: query.status });
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.sessions({ AND: and }, skip, take);
    const names = await this.repository.userNames(
      rows.flatMap((r) => [r.openedById, r.closedById]),
    );
    return paginated(
      rows.map((r) => sessionDto(r, names)),
      total,
      query,
    );
  }

  /** Session ouverte du caissier connecté (null s'il n'en a pas). */
  async current(): Promise<CashSessionDetail | null> {
    const userId = currentUserId();
    const row = userId ? await this.repository.openSessionOf(userId) : null;
    return row ? this.detail(row) : null;
  }

  private async visible(id: string): Promise<SessionRow> {
    const row = await this.repository.findSession(id);
    if (!row) throw notFound('Session de caisse introuvable.');
    if (row.openedById !== currentUserId() && !(await this.access.hasFull(P.cashSupervise))) {
      throw notFound('Session de caisse introuvable.');
    }
    return row;
  }

  async get(id: string): Promise<CashSessionDetail> {
    return this.detail(await this.visible(id));
  }

  private async detail(row: SessionRow): Promise<CashSessionDetail> {
    const names = await this.repository.userNames([
      row.openedById,
      row.closedById,
      ...row.transactions.map((t) => t.createdById),
    ]);
    const mine = row.openedById === currentUserId();
    const operate = row.status === 'open' && mine && (await this.access.hasFull(P.cashOperate));
    return sessionDetail(row, names, { operate, close: operate });
  }

  async open(input: OpenCashSessionInput): Promise<CashSessionDetail> {
    const register = await this.repository.findRegister(input.registerId);
    if (!register || register.archivedAt) throw notFound('Caisse introuvable.');
    const userId = currentUserId();
    if (!userId) throw notFound('Caisse introuvable.');
    const id = await this.repository.tx(async (tx) => {
      try {
        const row = await this.repository.createSession(tx, {
          institutionId: currentInstitutionId(),
          registerId: register.id,
          openingFloat: BigInt(input.openingFloat),
          openedById: userId,
        });
        await this.audit.log(
          {
            action: FinanceAudit.cashOpened,
            entity: 'cash',
            entityId: row.id,
            after: { register: register.name, openingFloat: String(input.openingFloat) },
          },
          tx,
        );
        return row.id;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw conflict(
            'CASH_SESSION_OPEN',
            'Cette caisse est déjà ouverte, ou vous avez déjà une caisse ouverte : clôturez-la d’abord.',
          );
        }
        throw error;
      }
    });
    return this.get(id);
  }

  private async own(tx: Parameters<Parameters<PaymentsRepository['tx']>[0]>[0], id: string) {
    await this.repository.lockSession(tx, id);
    const row = await this.repository.findSession(id, tx);
    if (!row) throw notFound('Session de caisse introuvable.');
    if (row.openedById !== currentUserId()) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_YOUR_CASH',
        'Seul le caissier qui a ouvert cette caisse y inscrit des mouvements et la clôture.',
      );
    }
    if (row.status !== 'open') throw conflict('CASH_SESSION_CLOSED', 'Cette caisse est clôturée.');
    return row;
  }

  async expense(id: string, input: CashExpenseInput): Promise<CashSessionDetail> {
    await this.visible(id);
    await this.repository.tx(async (tx) => {
      const row = await this.own(tx, id);
      const inHand = expectedCash(
        row.openingFloat,
        row.transactions.map((t) => t.amount),
      );
      const amount = BigInt(input.amount);
      if (amount > inHand) {
        throw conflict(
          'CASH_INSUFFICIENT',
          `La caisse ne contient que ${inHand} FCFA : dépense de ${amount} FCFA impossible.`,
        );
      }
      const reference = await this.numbering.next('cash_voucher', { client: tx });
      await this.repository.createCashTransaction(tx, {
        institutionId: currentInstitutionId(),
        sessionId: id,
        kind: 'expense',
        reference,
        amount: -amount,
        label: input.label,
        category: input.category ?? null,
        createdById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.cashExpense,
          entity: 'cash',
          entityId: id,
          after: { reference, amount: amount.toString(), label: input.label },
        },
        tx,
      );
    });
    return this.get(id);
  }

  async close(id: string, input: CloseCashSessionInput): Promise<CashSessionDetail> {
    await this.visible(id);
    await this.repository.tx(async (tx) => {
      const row = await this.own(tx, id);
      const expected = expectedCash(
        row.openingFloat,
        row.transactions.map((t) => t.amount),
      );
      const counted = BigInt(input.countedAmount);
      const difference = counted - expected;
      if (difference !== 0n && !input.note) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_FAILED',
          `Écart de caisse de ${difference} FCFA : expliquez-le dans l’observation de clôture.`,
          { fields: { note: 'Observation obligatoire en cas d’écart.' } },
        );
      }
      await this.repository.updateSession(tx, id, {
        status: 'closed',
        expectedAmount: expected,
        countedAmount: counted,
        difference,
        closingNote: input.note ?? null,
        closedAt: new Date(),
        closedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.cashClosed,
          entity: 'cash',
          entityId: id,
          before: { status: 'open' },
          after: {
            expected: expected.toString(),
            counted: counted.toString(),
            difference: difference.toString(),
            note: input.note ?? null,
          },
        },
        tx,
      );
    });
    return this.get(id);
  }

  async journal(id: string): Promise<GeneratedDocument> {
    const row = await this.visible(id);
    const dto = await this.detail(row);
    const data: CashJournalPdfData = {
      registerName: row.register.name,
      status: row.status,
      openedAt: row.openedAt.toISOString(),
      openedBy: dto.openedBy,
      closedAt: dto.closedAt,
      closedBy: dto.closedBy,
      openingFloat: row.openingFloat,
      rows: row.transactions.map((t) => ({
        at: t.createdAt.toISOString(),
        reference: t.reference,
        kind: CASH_TRANSACTION_KIND_LABELS[t.kind],
        label: t.label,
        amount: t.amount,
      })),
      receipts: BigInt(dto.receipts),
      outflows: BigInt(dto.expenses),
      expected: BigInt(dto.expectedAmount),
      counted: row.countedAmount,
      difference: row.difference,
      note: row.closingNote,
    };
    return this.documents.generate({
      template: 'finance.cash_journal',
      data,
      fileName: `journal-caisse-${row.register.name}-${row.openedAt.toISOString().slice(0, 10)}.pdf`,
    });
  }
}

function duplicate(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw conflict('DUPLICATE_NAME', 'Une caisse porte déjà ce nom.');
  }
  throw error;
}

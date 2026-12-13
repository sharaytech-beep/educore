import { HttpStatus, Injectable } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import {
  DECLARABLE_METHOD_KINDS,
  type ApproveDeclarationInput,
  type DeclarableMethodDto,
  type PaginatedResult,
  type PaymentDeclarationDto,
  type PaymentDeclarationInput,
  type PaymentDeclarationListQuery,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  isUniqueViolation,
  notFound,
  paginated,
  skipTake,
  todayIso,
  toIsoDate,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { fullName } from './finance.mapper';
import { FinanceAudit, FinanceEvents, FinancePermissions as P } from './finance.permissions';
import {
  PaymentDeclarationsRepository,
  type DeclarationRow,
} from './payment-declarations.repository';
import { PaymentsService } from './payments.service';

const PROOF_MAX_BYTES = 10 * 1024 * 1024;
const DECLARABLE = new Set<string>(DECLARABLE_METHOD_KINDS);

/**
 * Paiements Mobile Money déclarés (D-91), en attendant les paiements en ligne : l'étudiant ou son tuteur paie au
 * numéro marchand de l'établissement, puis déclare le transfert avec sa capture d'écran et sa référence. Le service
 * financier compare la capture avec le relevé du compte marchand : validée, la déclaration devient un paiement
 * (reçu numéroté, notification « paiement reçu ») ; refusée, elle garde son motif et l'étudiant est prévenu.
 * Le total déclaré en attente ne dépasse jamais le reste dû ; une référence de transaction ne sert qu'une fois.
 */
@Injectable()
export class PaymentDeclarationsService {
  constructor(
    private readonly repository: PaymentDeclarationsRepository,
    private readonly payments: PaymentsService,
    private readonly students: StudentsService,
    private readonly access: TeachersAccess,
    private readonly storage: StorageService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  /** Étudiants dont l'utilisateur voit les déclarations : null = tous (service financier). */
  private async scope(): Promise<string[] | null> {
    if (await this.access.hasFull(P.paymentRead)) return null;
    const userId = currentUserId();
    return userId ? this.students.ownStudentIds(userId, 'finance') : [];
  }

  private async visible(id: string): Promise<{ row: DeclarationRow; staff: boolean }> {
    const [row, scope] = await Promise.all([this.repository.find(id), this.scope()]);
    if (!row || (scope && !scope.includes(row.studentId))) {
      throw notFound('Déclaration introuvable.');
    }
    return { row, staff: scope === null };
  }

  /** Modes Mobile Money actifs, avec les consignes de l'établissement (numéro marchand…). */
  async methods(): Promise<DeclarableMethodDto[]> {
    await this.payments.methods(); // crée les modes usuels s'ils n'existent pas encore
    return this.repository.declarableMethods();
  }

  async submit(
    invoiceId: string,
    input: PaymentDeclarationInput,
    upload: UploadedImage | undefined,
  ): Promise<PaymentDeclarationDto> {
    const invoice = await this.repository.findInvoice(invoiceId);
    if (!invoice || invoice.kind !== 'invoice' || invoice.status === 'draft') {
      throw notFound('Facture introuvable.');
    }
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentIds(userId, 'finance') : [];
    if (!own.includes(invoice.studentId)) throw notFound('Facture introuvable.');
    if (invoice.status !== 'issued' && invoice.status !== 'partially_paid') {
      throw conflict('NOTHING_TO_PAY', 'Cette facture n’a plus de reste dû.');
    }

    const method = await this.repository.findMethod(input.methodId);
    if (!method || !method.active || !DECLARABLE.has(method.kind)) {
      throw invalid('methodId', 'Choisissez Wave, Orange Money ou Free Money.');
    }
    if (input.paidOn > todayIso()) {
      throw invalid('paidOn', 'La date du transfert ne peut pas être dans le futur.');
    }
    const reference = input.transactionReference.trim();
    const already = await this.repository.paymentWithReference(method.id, reference);
    if (already) {
      throw conflict(
        'DUPLICATE_TRANSACTION',
        `Cette transaction est déjà enregistrée (reçu ${already.reference}).`,
      );
    }

    // La capture est vérifiée (format réel, taille, antivirus) et chiffrée avant toute écriture.
    const file = await this.storage.saveDocument(upload, {
      purpose: 'payment_proof',
      formats: ['jpeg', 'png', 'webp', 'pdf'],
      maxBytes: PROOF_MAX_BYTES,
      encrypt: true,
    });

    const id = await this.repository
      .tx(async (tx) => {
        // Relu sous verrou : un paiement ou une autre déclaration a pu arriver entre-temps.
        const locked = await this.repository.lockInvoice(tx, invoice.id);
        const balance = locked.total - locked.paidAmount - locked.creditedAmount;
        const pending = await this.repository.pendingAmount(invoice.id, tx);
        const amount = BigInt(input.amount);
        if (amount + pending > balance) {
          throw conflict(
            'ALLOCATION_EXCEEDS_BALANCE',
            pending > 0n
              ? `Le montant dépasse le reste dû : ${formatFcfa(balance)} restent à payer, dont ${formatFcfa(pending)} déjà déclarés et en cours de vérification.`
              : `Le montant (${formatFcfa(amount)}) dépasse le reste dû de la facture (${formatFcfa(balance)}).`,
          );
        }
        const row = await this.repository.create(tx, {
          institutionId: currentInstitutionId(),
          studentId: invoice.studentId,
          invoiceId: invoice.id,
          methodId: method.id,
          amount,
          paidOn: fromIsoDate(input.paidOn),
          transactionReference: reference,
          payerPhone: input.payerPhone ?? null,
          note: input.note ?? null,
          proofFileId: file.id,
          createdById: userId,
        });
        await this.audit.log(
          {
            action: FinanceAudit.paymentDeclared,
            entity: 'payment_declaration',
            entityId: row.id,
            after: {
              invoiceId: invoice.id,
              method: method.label,
              amount: amount.toString(),
              transactionReference: reference,
            },
          },
          tx,
        );
        return row.id;
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) {
          throw conflict(
            'DUPLICATE_TRANSACTION',
            'Cette référence de transaction a déjà été déclarée.',
          );
        }
        throw error;
      });
    return this.get(id);
  }

  async list(
    query: PaymentDeclarationListQuery,
  ): Promise<PaginatedResult<PaymentDeclarationDto> & { pending: number | null }> {
    const scope = await this.scope();
    const and: Prisma.PaymentDeclarationWhereInput[] = [];
    if (scope) and.push({ studentId: { in: scope } });
    if (query.status) and.push({ status: query.status });
    if (query.invoiceId) and.push({ invoiceId: query.invoiceId });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.q) {
      const q = query.q.trim();
      and.push({
        OR: [
          { transactionReference: { contains: q, mode: 'insensitive' } },
          { student: { lastName: { contains: q, mode: 'insensitive' } } },
          { student: { firstName: { contains: q, mode: 'insensitive' } } },
          { student: { matricule: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    const { skip, take } = skipTake(query);
    const [[rows, total], pending, canReview] = await Promise.all([
      this.repository.list({ AND: and }, skip, take),
      scope ? Promise.resolve(null) : this.repository.countPending(),
      scope ? Promise.resolve(false) : this.access.hasFull(P.paymentCreate),
    ]);
    const names = scope ? new Map<string, string>() : await this.names(rows);
    return {
      ...paginated(
        rows.map((r) => this.dto(r, names, canReview)),
        total,
        query,
      ),
      pending,
    };
  }

  async get(id: string): Promise<PaymentDeclarationDto> {
    const { row, staff } = await this.visible(id);
    const canReview = staff && (await this.access.hasFull(P.paymentCreate));
    return this.dto(row, staff ? await this.names([row]) : new Map(), canReview);
  }

  async file(id: string): Promise<StoredFileContent> {
    const { row } = await this.visible(id);
    const file = await this.storage.read(row.proofFileId);
    if (!file) throw notFound('Capture introuvable.');
    return file;
  }

  /** Validation : enregistre le paiement (affecté à la facture déclarée), émet le reçu. */
  async approve(id: string, input: ApproveDeclarationInput): Promise<PaymentDeclarationDto> {
    await this.visible(id);
    const reviewerId = currentUserId();
    const paymentId = await this.repository.tx(async (tx) => {
      await this.repository.lock(tx, id);
      const row = (await this.repository.find(id, tx))!;
      if (row.status !== 'pending') throw alreadyReviewed();
      const already = await this.repository.paymentWithReference(
        row.methodId,
        row.transactionReference,
        tx,
      );
      if (already) {
        throw conflict(
          'DUPLICATE_TRANSACTION',
          `Cette transaction est déjà enregistrée (reçu ${already.reference}) : refusez la déclaration.`,
        );
      }
      const amount = input.amount !== undefined ? BigInt(input.amount) : row.amount;
      const paymentId = await this.payments.recordIn(tx, {
        studentId: row.studentId,
        methodId: row.methodId,
        channel: 'declared',
        amount,
        paidOn: toIsoDate(row.paidOn),
        externalReference: row.transactionReference,
        payerName: row.payerPhone,
        notes:
          amount === row.amount
            ? 'Paiement Mobile Money déclaré, vérifié sur capture.'
            : `Paiement Mobile Money déclaré (${formatFcfa(row.amount)}), montant corrigé après vérification.`,
        allocations: null,
        onlyInvoiceIds: [row.invoiceId],
        cashSessionId: null,
        createdById: reviewerId,
      });
      await this.repository.update(tx, id, {
        status: 'approved',
        paymentId,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.paymentDeclarationApproved,
          entity: 'payment_declaration',
          entityId: id,
          before: { status: 'pending', amount: row.amount.toString() },
          after: { status: 'approved', paymentId, amount: amount.toString() },
        },
        tx,
      );
      return paymentId;
    });
    await this.payments.issueReceipt(paymentId);
    return this.get(id);
  }

  /** Refus motivé : rien n'est enregistré ; l'étudiant voit le motif et reçoit une notification. */
  async reject(id: string, reason: string): Promise<PaymentDeclarationDto> {
    await this.visible(id);
    await this.repository.tx(async (tx) => {
      await this.repository.lock(tx, id);
      const row = (await this.repository.find(id, tx))!;
      if (row.status !== 'pending') throw alreadyReviewed();
      await this.repository.update(tx, id, {
        status: 'rejected',
        rejectReason: reason,
        reviewedById: currentUserId(),
        reviewedAt: new Date(),
      });
      await this.audit.log(
        {
          action: FinanceAudit.paymentDeclarationRejected,
          entity: 'payment_declaration',
          entityId: id,
          before: { status: 'pending' },
          after: { status: 'rejected', reason },
        },
        tx,
      );
      await this.events.publish(tx, FinanceEvents.paymentDeclarationRejected, {
        declarationId: id,
        studentId: row.studentId,
        amount: row.amount.toString(),
        method: row.method.label,
        transactionReference: row.transactionReference,
        reason,
      });
    });
    return this.get(id);
  }

  private names(rows: DeclarationRow[]) {
    return this.repository.userNames(rows.flatMap((r) => [r.createdById, r.reviewedById]));
  }

  private dto(
    r: DeclarationRow,
    names: Map<string, string>,
    canReview: boolean,
  ): PaymentDeclarationDto {
    const balance = r.invoice.total - r.invoice.paidAmount - r.invoice.creditedAmount;
    return {
      id: r.id,
      student: { id: r.student.id, name: fullName(r.student), matricule: r.student.matricule },
      invoice: { id: r.invoice.id, number: r.invoice.number, balance: Number(balance) },
      method: r.method,
      amount: Number(r.amount),
      paidOn: toIsoDate(r.paidOn),
      transactionReference: r.transactionReference,
      payerPhone: r.payerPhone,
      note: r.note,
      proofMimeType: r.proofFile.mimeType,
      status: r.status,
      rejectReason: r.rejectReason,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      reviewedBy: r.reviewedById ? (names.get(r.reviewedById) ?? null) : null,
      payment: r.payment,
      createdAt: r.createdAt.toISOString(),
      createdBy: r.createdById ? (names.get(r.createdById) ?? null) : null,
      can: { review: canReview && r.status === 'pending' },
    };
  }
}

function invalid(field: string, message: string): ApiException {
  return new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', message, {
    fields: { [field]: message },
  });
}

function alreadyReviewed(): ApiException {
  return conflict('ALREADY_REVIEWED', 'Cette déclaration a déjà été traitée.');
}

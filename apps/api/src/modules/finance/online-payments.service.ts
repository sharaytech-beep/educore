import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  type PaymentIntentDto,
  type PaymentProviderKey,
  type PaymentProviderStatusDto,
  type PayOnlineInput,
} from '@educore/validation';
import type { TenantTransactionClient } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import { conflict, currentInstitutionId, currentUserId, notFound } from '../../core/common';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { runWithContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import {
  InvalidWebhookSignature,
  ProviderError,
  type PaymentProvider,
  type ProviderPaymentState,
} from '../../integrations/payments/payment-provider';
import { PaymentProviders } from '../../integrations/payments/payment-providers';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { todayIso } from './finance.mapper';
import { FinanceAudit, FinancePermissions as P } from './finance.permissions';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';

type Tx = TenantTransactionClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Paiement en ligne (module 15, D-67). L'étudiant (ou son tuteur) ouvre une session chez l'opérateur ; le paiement
 * n'est enregistré que sur une confirmation côté serveur : notification signée de l'opérateur, ou interrogation de
 * son API. Le retour du navigateur ne confirme jamais rien. Montant et devise sont recontrôlés ; chaque
 * notification est journalisée et une notification rejouée est ignorée.
 */
@Injectable()
export class OnlinePaymentsService {
  private readonly logger = new Logger(OnlinePaymentsService.name);

  constructor(
    private readonly repository: PaymentsRepository,
    private readonly payments: PaymentsService,
    private readonly providers: PaymentProviders,
    private readonly students: StudentsService,
    private readonly access: TeachersAccess,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  statuses(): PaymentProviderStatusDto[] {
    return this.providers.all().map((p) => ({
      provider: p.key,
      label: p.label,
      ...p.availability(),
    }));
  }

  private provider(key: string): PaymentProvider {
    const provider = this.providers.get(key);
    if (!provider) throw notFound('Opérateur inconnu.');
    return provider;
  }

  /** Factures que l'utilisateur peut payer en ligne : celles des étudiants liés à son compte. */
  private async ownStudent(studentId: string): Promise<void> {
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentIds(userId, 'finance') : [];
    if (!own.includes(studentId)) throw notFound('Facture introuvable.');
  }

  async start(invoiceId: string, input: PayOnlineInput): Promise<PaymentIntentDto> {
    const provider = this.provider(input.provider);
    const availability = provider.availability();
    if (!availability.available) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'PROVIDER_UNAVAILABLE',
        availability.reason!,
      );
    }
    const method = await this.repository.methodOfKind(provider.key);
    if (!method) {
      throw conflict(
        'METHOD_DISABLED',
        `Le paiement ${provider.label} n’est pas activé dans les modes de paiement de l’établissement.`,
      );
    }
    const target = await this.repository.findInvoiceById(invoiceId);
    if (!target || target.kind !== 'invoice' || target.status === 'draft') {
      throw notFound('Facture introuvable.');
    }
    await this.ownStudent(target.studentId);
    const intentId = await this.repository.tx(async (tx) => {
      await this.repository.lockInvoices(tx, [invoiceId]);
      const invoice = (await this.repository.findIssuedInvoice(tx, invoiceId))!;
      const balance = invoice.total - invoice.paidAmount - invoice.creditedAmount;
      if ((invoice.status !== 'issued' && invoice.status !== 'partially_paid') || balance <= 0n) {
        throw conflict('NOTHING_TO_PAY', 'Cette facture n’a plus de reste dû.');
      }
      const amount = input.amount !== undefined ? BigInt(input.amount) : balance;
      if (amount > balance) {
        throw conflict(
          'ALLOCATION_EXCEEDS_BALANCE',
          `Le montant (${amount} FCFA) dépasse le reste dû de la facture (${balance} FCFA).`,
        );
      }
      const intent = await this.repository.createIntent(tx, {
        institutionId: currentInstitutionId(),
        provider: provider.key,
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        amount,
        createdById: currentUserId(),
      });
      return intent.id;
    });
    const back = (outcome: string) =>
      `${this.env.APP_URL}/paiement/retour?paiement=${intentId}&issue=${outcome}`;
    try {
      const intent = await this.repository.findIntent(intentId);
      const session = await provider.initiate({
        intentId,
        amount: intent!.amount,
        currency: 'XOF',
        successUrl: back('succes'),
        errorUrl: back('echec'),
      });
      await this.repository.updateIntent(undefined, intentId, {
        providerSessionId: session.sessionId,
        checkoutUrl: session.checkoutUrl,
        expiresAt: session.expiresAt,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      await this.repository.updateIntent(undefined, intentId, {
        status: 'failed',
        failureReason: reason.slice(0, 500),
      });
      throw new ApiException(
        HttpStatus.BAD_GATEWAY,
        'PROVIDER_ERROR',
        `${provider.label} n’a pas pu ouvrir le paiement : ${reason}`,
      );
    }
    return this.get(intentId);
  }

  /**
   * État d'un paiement en ligne. S'il est encore en attente, l'opérateur est interrogé côté serveur : c'est cette
   * réponse, jamais les paramètres de l'adresse de retour, qui confirme le paiement.
   */
  async get(id: string): Promise<PaymentIntentDto> {
    let intent = await this.repository.findIntent(id);
    if (!intent) throw notFound('Paiement introuvable.');
    if (!(await this.access.hasFull(P.paymentRead))) await this.ownStudent(intent.studentId);
    if (intent.status === 'pending' && intent.providerSessionId) {
      const provider = this.providers.get(intent.provider);
      if (provider?.availability().available) {
        try {
          const state = await provider.status(intent.providerSessionId);
          if (state.status !== 'pending') {
            await this.repository.tx((tx) => this.settle(tx, id, state, 'status_check'));
            intent = (await this.repository.findIntent(id))!;
          }
        } catch (error) {
          this.logger.warn(`Vérification ${intent.provider} impossible : ${String(error)}`);
        }
      }
    }
    if (intent.payment && intent.status === 'succeeded') {
      await this.payments.issueReceipt(intent.payment.id);
    }
    return {
      id: intent.id,
      provider: intent.provider as PaymentProviderKey,
      invoiceId: intent.invoiceId,
      invoiceNumber: intent.invoice.number,
      amount: Number(intent.amount),
      status: intent.status,
      checkoutUrl: intent.status === 'pending' ? intent.checkoutUrl : null,
      failureReason: intent.failureReason,
      paymentId: intent.payment?.id ?? null,
      paymentReference: intent.payment?.reference ?? null,
      createdAt: intent.createdAt.toISOString(),
    };
  }

  /**
   * Notification d'un opérateur (route publique). Signature invalide → refus (rien n'est enregistré, l'incident est
   * journalisé). Valide : journal de l'événement (une seule fois par identifiant), puis confirmation.
   */
  async webhook(
    providerKey: string,
    rawBody: Buffer | undefined,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<{ received: true; outcome: string }> {
    const provider = this.provider(providerKey);
    if (!rawBody) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INVALID_WEBHOOK',
        'Corps de notification absent.',
      );
    }
    let notification;
    try {
      notification = provider.parseWebhook(rawBody, headers, new Date());
    } catch (error) {
      if (error instanceof InvalidWebhookSignature) {
        this.logger.warn(`Notification ${provider.label} refusée : ${error.message}`);
        throw new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_SIGNATURE', 'Signature invalide.');
      }
      throw error;
    }
    const intentId = notification.state?.clientReference ?? null;
    const institutionId =
      intentId && UUID.test(intentId) ? await this.repository.intentInstitution(intentId) : null;
    if (!institutionId) {
      // Événement sans paiement EDUCORE associé (test de l'opérateur, autre application) : accusé, sans effet.
      this.logger.log(`Notification ${provider.label} ${notification.type} sans paiement associé.`);
      return { received: true, outcome: 'ignored' };
    }
    return runWithContext({ institutionId }, async () => {
      const result = await this.repository.tx(async (tx) => {
        const intent = await this.repository.findIntent(intentId!, tx);
        if (!intent || intent.provider !== provider.key)
          return { received: true as const, outcome: 'ignored' };
        const outcome = notification.state ? 'processed' : 'logged';
        const fresh = await this.repository.recordProviderEvent(tx, {
          institutionId,
          provider: provider.key,
          providerEventId: notification.eventId,
          providerTransactionId: notification.state?.transactionId ?? null,
          eventType: notification.type,
          intentId: intent.id,
          payload: notification.payload as object,
          outcome,
        });
        if (!fresh) return { received: true as const, outcome: 'duplicate' };
        if (notification.state) await this.settle(tx, intent.id, notification.state, 'webhook');
        return { received: true as const, outcome };
      });
      if (result.outcome === 'processed') {
        const intent = await this.repository.findIntent(intentId!);
        if (intent?.payment) await this.payments.issueReceipt(intent.payment.id);
      }
      return result;
    });
  }

  /** Applique un état confirmé côté serveur à un paiement en ligne en attente (idempotent, sous verrou). */
  private async settle(
    tx: Tx,
    intentId: string,
    state: ProviderPaymentState,
    source: 'webhook' | 'status_check',
  ): Promise<void> {
    await this.repository.lockIntent(tx, intentId);
    const intent = await this.repository.findIntent(intentId, tx);
    if (!intent || intent.status !== 'pending') return;
    if (
      state.sessionId &&
      intent.providerSessionId &&
      state.sessionId !== intent.providerSessionId
    ) {
      throw new ProviderError('Session de l’opérateur différente de celle du paiement.');
    }
    if (state.status === 'failed' || state.status === 'expired') {
      await this.repository.updateIntent(tx, intentId, {
        status: state.status,
        failureReason: state.reason?.slice(0, 500) ?? null,
        completedAt: new Date(),
      });
      return;
    }
    if (state.status !== 'succeeded') return;
    if (state.amount !== intent.amount || (state.currency && state.currency !== 'XOF')) {
      await this.repository.updateIntent(tx, intentId, {
        status: 'failed',
        failureReason: `Montant confirmé (${state.amount ?? '?'} ${state.currency ?? ''}) différent du montant demandé : à vérifier par le service financier.`,
        completedAt: new Date(),
      });
      this.logger.error(`Paiement en ligne ${intentId} : montant confirmé incohérent.`);
      return;
    }
    const method = await this.repository.methodOfKind(intent.provider as 'wave', tx);
    if (!method) throw new ProviderError('Mode de paiement de l’opérateur désactivé.');
    const paymentId = await this.payments.recordIn(tx, {
      studentId: intent.studentId,
      methodId: method.id,
      channel: 'online',
      amount: intent.amount,
      paidOn: todayIso(),
      externalReference: state.transactionId,
      payerName: null,
      notes: null,
      allocations: null,
      onlyInvoiceIds: [intent.invoiceId],
      cashSessionId: null,
      intentId,
      createdById: intent.createdById,
    });
    await this.repository.updateIntent(tx, intentId, {
      status: 'succeeded',
      completedAt: new Date(),
    });
    await this.audit.log(
      {
        action: FinanceAudit.onlinePaymentConfirmed,
        entity: 'online_payment',
        entityId: intentId,
        after: {
          provider: intent.provider,
          source,
          paymentId,
          transactionId: state.transactionId,
          amount: intent.amount.toString(),
        },
      },
      tx,
    );
  }
}

/**
 * Interface commune des opérateurs de paiement en ligne (mobile money). Chaque adaptateur parle l'API officielle
 * de son opérateur. Règles (PRD §9.9, prompt 15) :
 *  - un paiement n'est confirmé que côté serveur (notification signée ou interrogation de l'API), jamais sur la foi
 *    du retour du navigateur ;
 *  - sans clés d'API, l'adaptateur est désactivé et le dit : aucun paiement n'est simulé.
 */

export type ProviderKey = 'wave' | 'orange_money';

export interface ProviderAvailability {
  available: boolean;
  /** Raison de l'indisponibilité, en français. */
  reason: string | null;
}

export interface CheckoutRequest {
  /** Identifiant du paiement en ligne EDUCORE, renvoyé par l'opérateur (référence client). */
  intentId: string;
  amount: bigint;
  currency: 'XOF';
  successUrl: string;
  errorUrl: string;
}

export interface CheckoutSession {
  sessionId: string;
  checkoutUrl: string;
  expiresAt: Date | null;
}

export interface ProviderPaymentState {
  status: 'pending' | 'succeeded' | 'failed' | 'expired';
  transactionId: string | null;
  amount: bigint | null;
  currency: string | null;
  /** Identifiant EDUCORE renvoyé par l'opérateur. */
  clientReference: string | null;
  sessionId: string | null;
  reason: string | null;
}

export interface WebhookNotification {
  /** Identifiant de l'événement chez l'opérateur (idempotence). */
  eventId: string;
  type: string;
  /** null : type d'événement sans effet sur les paiements (journalisé seulement). */
  state: ProviderPaymentState | null;
  payload: unknown;
}

/** Signature absente, invalide ou trop ancienne : la notification est refusée. */
export class InvalidWebhookSignature extends Error {}

/** Opérateur injoignable ou réponse inattendue. */
export class ProviderError extends Error {}

export interface PaymentProvider {
  readonly key: ProviderKey;
  readonly label: string;
  availability(): ProviderAvailability;
  initiate(request: CheckoutRequest): Promise<CheckoutSession>;
  /** Interroge l'opérateur sur l'état d'une session (confirmation côté serveur). */
  status(sessionId: string): Promise<ProviderPaymentState>;
  /** Vérifie la signature sur le corps brut, puis lit la notification. */
  parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
    now: Date,
  ): WebhookNotification;
}

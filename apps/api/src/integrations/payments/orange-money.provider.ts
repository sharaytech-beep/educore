import type {
  CheckoutSession,
  PaymentProvider,
  ProviderAvailability,
  ProviderPaymentState,
  WebhookNotification,
} from './payment-provider';
import { InvalidWebhookSignature, ProviderError } from './payment-provider';

const NOT_WIRED =
  'Paiement Orange Money non activé : la spécification de l’API marchande Orange Money Sénégal (Sonatel) n’est ' +
  'remise qu’à l’adhésion du compte marchand ; l’adaptateur sera branché sur cette API officielle dès sa réception ' +
  '(clés ORANGE_MONEY_*). Les paiements Orange Money reçus au guichet s’enregistrent normalement.';

/**
 * Orange Money — volontairement désactivé (D-67) : la documentation technique de l'API marchande n'est pas
 * publique. Aucun format n'est deviné et aucun paiement n'est simulé ; toute tentative est refusée clairement.
 */
export class OrangeMoneyProvider implements PaymentProvider {
  readonly key = 'orange_money' as const;
  readonly label = 'Orange Money';

  availability(): ProviderAvailability {
    return { available: false, reason: NOT_WIRED };
  }

  initiate(): Promise<CheckoutSession> {
    return Promise.reject(new ProviderError(NOT_WIRED));
  }

  status(): Promise<ProviderPaymentState> {
    return Promise.reject(new ProviderError(NOT_WIRED));
  }

  parseWebhook(): WebhookNotification {
    throw new InvalidWebhookSignature(NOT_WIRED);
  }
}

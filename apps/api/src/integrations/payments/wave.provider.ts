import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  CheckoutRequest,
  CheckoutSession,
  PaymentProvider,
  ProviderAvailability,
  ProviderPaymentState,
  WebhookNotification,
} from './payment-provider';
import { InvalidWebhookSignature, ProviderError } from './payment-provider';

/** Âge maximal d'une notification signée (documentation Wave : rejeter au-delà de 5 minutes). */
const MAX_AGE_SECONDS = 300;

export interface WaveConfig {
  apiKey?: string;
  webhookSecret?: string;
  apiUrl: string;
}

interface WaveSession {
  id: string;
  amount?: string;
  currency?: string;
  checkout_status?: 'open' | 'complete' | 'expired';
  payment_status?: 'processing' | 'cancelled' | 'succeeded';
  transaction_id?: string | null;
  client_reference?: string | null;
  wave_launch_url?: string;
  when_expires?: string;
  last_payment_error?: { code?: string; message?: string } | null;
}

/**
 * Wave — API Checkout officielle (docs.wave.com/checkout, docs.wave.com/webhook) :
 *  - POST /v1/checkout/sessions (Bearer clé d'API) → wave_launch_url, à ouvrir dans le navigateur du payeur ;
 *  - GET /v1/checkout/sessions/:id pour l'état ;
 *  - webhooks signés : en-tête Wave-Signature « t=<horodatage>,v1=<hmac> », HMAC-SHA256 (secret de webhook) de
 *    l'horodatage suivi du corps brut ; événements checkout.session.completed et checkout.session.payment_failed.
 */
export class WaveProvider implements PaymentProvider {
  readonly key = 'wave' as const;
  readonly label = 'Wave';

  constructor(
    private readonly config: WaveConfig,
    private readonly http: typeof fetch = fetch,
  ) {}

  availability(): ProviderAvailability {
    if (!this.config.apiKey || !this.config.webhookSecret) {
      return {
        available: false,
        reason:
          'Paiement Wave désactivé : la clé d’API (WAVE_API_KEY) et le secret de webhook (WAVE_WEBHOOK_SECRET) ' +
          'du compte marchand ne sont pas configurés.',
      };
    }
    return { available: true, reason: null };
  }

  async initiate(request: CheckoutRequest): Promise<CheckoutSession> {
    const session = await this.call<WaveSession>('POST', '/v1/checkout/sessions', {
      amount: request.amount.toString(),
      currency: request.currency,
      success_url: request.successUrl,
      error_url: request.errorUrl,
      client_reference: request.intentId,
    });
    if (!session.id || !session.wave_launch_url) {
      throw new ProviderError('Réponse Wave inattendue : session sans lien de paiement.');
    }
    return {
      sessionId: session.id,
      checkoutUrl: session.wave_launch_url,
      expiresAt: session.when_expires ? new Date(session.when_expires) : null,
    };
  }

  async status(sessionId: string): Promise<ProviderPaymentState> {
    const session = await this.call<WaveSession>(
      'GET',
      `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    );
    return stateOf(session);
  }

  parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
    now: Date,
  ): WebhookNotification {
    const secret = this.config.webhookSecret;
    if (!secret) throw new InvalidWebhookSignature('Secret de webhook Wave non configuré.');
    const header = headers['wave-signature'];
    const value = Array.isArray(header) ? header[0] : header;
    if (!value) throw new InvalidWebhookSignature('En-tête Wave-Signature absent.');
    const parts = value.split(',').map((p) => p.trim());
    const timestamp = parts.find((p) => p.startsWith('t='))?.slice(2) ?? '';
    const signatures = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
    if (!/^\d+$/.test(timestamp) || signatures.length === 0) {
      throw new InvalidWebhookSignature('En-tête Wave-Signature mal formé.');
    }
    const age = Math.floor(now.getTime() / 1000) - Number(timestamp);
    if (Math.abs(age) > MAX_AGE_SECONDS) {
      throw new InvalidWebhookSignature('Notification Wave trop ancienne (plus de 5 minutes).');
    }
    const expected = createHmac('sha256', secret)
      .update(Buffer.concat([Buffer.from(timestamp, 'utf8'), rawBody]))
      .digest();
    const valid = signatures.some((s) => {
      if (!/^[0-9a-f]{64}$/i.test(s)) return false;
      const given = Buffer.from(s, 'hex');
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
    if (!valid) throw new InvalidWebhookSignature('Signature Wave invalide.');

    let body: { id?: string; type?: string; data?: WaveSession };
    try {
      body = JSON.parse(rawBody.toString('utf8')) as typeof body;
    } catch {
      throw new InvalidWebhookSignature('Corps de notification illisible.');
    }
    if (!body.id || !body.type) throw new InvalidWebhookSignature('Notification Wave incomplète.');
    const relevant =
      body.type === 'checkout.session.completed' || body.type === 'checkout.session.payment_failed';
    return {
      eventId: body.id,
      type: body.type,
      state: relevant && body.data ? stateOf(body.data, body.type) : null,
      payload: body,
    };
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    if (!this.config.apiKey) throw new ProviderError('Clé d’API Wave non configurée.');
    let response: Response;
    try {
      response = await this.http(new URL(path, this.config.apiUrl), {
        method,
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      throw new ProviderError(
        `Wave injoignable : ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const text = await response.text();
    if (!response.ok) {
      throw new ProviderError(`Wave a refusé la demande (HTTP ${response.status}).`);
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ProviderError('Réponse Wave illisible.');
    }
  }
}

function stateOf(s: WaveSession, eventType?: string): ProviderPaymentState {
  let status: ProviderPaymentState['status'] = 'pending';
  if (s.payment_status === 'succeeded' && (s.checkout_status ?? 'complete') === 'complete') {
    status = 'succeeded';
  } else if (eventType === 'checkout.session.payment_failed' || s.payment_status === 'cancelled') {
    status = 'failed';
  } else if (s.checkout_status === 'expired') {
    status = 'expired';
  }
  const amount = s.amount && /^\d+$/.test(s.amount) ? BigInt(s.amount) : null;
  return {
    status,
    transactionId: s.transaction_id ?? null,
    amount,
    currency: s.currency ?? null,
    clientReference: s.client_reference ?? null,
    sessionId: s.id ?? null,
    reason: s.last_payment_error?.message ?? null,
  };
}

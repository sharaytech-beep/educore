import {
  ChannelError,
  httpFailure,
  type ChannelAvailability,
  type NotificationChannelAdapter,
  type OutboundMessage,
} from './notification-channel';

export interface OrangeSmsConfig {
  clientId?: string;
  clientSecret?: string;
  /** Numéro expéditeur du contrat, au format +221… */
  sender?: string;
  senderName?: string;
  apiUrl: string;
}

/**
 * SMS par l'API SMS d'Orange Developer (« SMS Senegal ») : jeton OAuth 2.0 v3 (client credentials), puis
 * POST /smsmessaging/v1/outbound/tel:+{expéditeur}/requests. Le jeton est conservé jusqu'à son expiration.
 */
export class OrangeSmsChannel implements NotificationChannelAdapter {
  readonly channel = 'sms' as const;
  private token?: { value: string; expiresAt: number };

  constructor(
    private readonly config: OrangeSmsConfig,
    private readonly http: typeof fetch = fetch,
  ) {}

  status(): ChannelAvailability {
    if (!this.config.clientId || !this.config.clientSecret || !this.config.sender) {
      return {
        available: false,
        reason:
          'Identifiants Orange SMS absents (ORANGE_SMS_CLIENT_ID, ORANGE_SMS_CLIENT_SECRET, ORANGE_SMS_SENDER).',
      };
    }
    return { available: true, reason: null };
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;
    const basic = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString(
      'base64',
    );
    const res = await this.call(new URL('/oauth/v3/token', this.config.apiUrl), {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
    });
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new ChannelError('Orange SMS : jeton absent de la réponse.');
    this.token = {
      value: json.access_token,
      expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
    };
    return json.access_token;
  }

  private async call(url: URL, init: RequestInit): Promise<Response> {
    let res: Response;
    try {
      res = await this.http(url, { ...init, signal: AbortSignal.timeout(15_000) });
    } catch (error) {
      throw new ChannelError(`Orange SMS injoignable : ${(error as Error).message}`);
    }
    if (!res.ok) {
      if (res.status === 401) this.token = undefined;
      throw httpFailure('Orange SMS', res.status, await res.text().catch(() => ''));
    }
    return res;
  }

  async send(message: OutboundMessage): Promise<{ providerMessageId: string | null }> {
    if (!this.status().available) throw new ChannelError('SMS non configuré.', true);
    const sender = `tel:${this.config.sender}`;
    const res = await this.call(
      new URL(
        `/smsmessaging/v1/outbound/${encodeURIComponent(sender)}/requests`,
        this.config.apiUrl,
      ),
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${await this.accessToken()}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          outboundSMSMessageRequest: {
            address: `tel:${message.to}`,
            senderAddress: sender,
            ...(this.config.senderName ? { senderName: this.config.senderName } : {}),
            outboundSMSTextMessage: { message: message.text },
          },
        }),
      },
    );
    const json = (await res.json().catch(() => ({}))) as {
      outboundSMSMessageRequest?: { resourceURL?: string };
    };
    return { providerMessageId: json.outboundSMSMessageRequest?.resourceURL ?? null };
  }
}

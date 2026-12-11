import {
  ChannelError,
  httpFailure,
  type ChannelAvailability,
  type NotificationChannelAdapter,
  type OutboundMessage,
} from './notification-channel';

export interface WhatsAppConfig {
  phoneNumberId?: string;
  accessToken?: string;
  /** Modèle de message approuvé par Meta, avec un paramètre de corps (le texte de la notification). */
  templateName?: string;
  language: string;
  apiUrl: string;
}

/**
 * WhatsApp Business par l'API Cloud de Meta. Un message à l'initiative de l'établissement doit utiliser un
 * modèle approuvé : le texte rendu est passé comme unique paramètre du corps du modèle.
 */
export class WhatsAppChannel implements NotificationChannelAdapter {
  readonly channel = 'whatsapp' as const;

  constructor(
    private readonly config: WhatsAppConfig,
    private readonly http: typeof fetch = fetch,
  ) {}

  status(): ChannelAvailability {
    if (!this.config.phoneNumberId || !this.config.accessToken || !this.config.templateName) {
      return {
        available: false,
        reason:
          'WhatsApp Business non configuré (WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN, WHATSAPP_TEMPLATE_NAME).',
      };
    }
    return { available: true, reason: null };
  }

  async send(message: OutboundMessage): Promise<{ providerMessageId: string | null }> {
    if (!this.status().available) throw new ChannelError('WhatsApp non configuré.', true);
    // Paramètre de modèle : une ligne, 1 024 caractères au plus (règle de Meta).
    const text = message.text.replace(/\s+/g, ' ').trim().slice(0, 1024);
    let res: Response;
    try {
      res = await this.http(
        `${this.config.apiUrl.replace(/\/$/, '')}/${this.config.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: message.to.replace(/^\+/, ''),
            type: 'template',
            template: {
              name: this.config.templateName,
              language: { code: this.config.language },
              components: [{ type: 'body', parameters: [{ type: 'text', text }] }],
            },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch (error) {
      throw new ChannelError(`WhatsApp injoignable : ${(error as Error).message}`);
    }
    if (!res.ok) throw httpFailure('WhatsApp', res.status, await res.text().catch(() => ''));
    const json = (await res.json().catch(() => ({}))) as { messages?: { id?: string }[] };
    return { providerMessageId: json.messages?.[0]?.id ?? null };
  }
}

import { MailService } from '../../core/mail/mail.service';
import {
  ChannelError,
  type ChannelAvailability,
  type NotificationChannelAdapter,
  type OutboundMessage,
} from './notification-channel';

/** E-mail par le SMTP de la plateforme (Mailpit en développement). */
export class EmailChannel implements NotificationChannelAdapter {
  readonly channel = 'email' as const;

  constructor(private readonly mail: MailService) {}

  status(): ChannelAvailability {
    return { available: true, reason: null };
  }

  async send(message: OutboundMessage): Promise<{ providerMessageId: string | null }> {
    try {
      const id = await this.mail.send({
        to: message.name ? { name: message.name, address: message.to } : message.to,
        subject: message.subject ?? '',
        text: message.text,
        html: message.html ?? message.text,
        attachments: message.attachments,
      });
      return { providerMessageId: id };
    } catch (error) {
      const code = (error as { responseCode?: number }).responseCode;
      // 5xx SMTP : adresse ou message refusé définitivement ; le reste (réseau, 4xx temporaires) se réessaie.
      throw new ChannelError(
        `SMTP : ${(error as Error).message}`,
        code !== undefined && code >= 500,
      );
    }
  }
}

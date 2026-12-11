import { Inject, Injectable } from '@nestjs/common';
import type { ExternalChannel } from '@educore/validation';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { MailService } from '../../core/mail/mail.service';
import { EmailChannel } from './email.channel';
import {
  ChannelError,
  type ChannelAvailability,
  type NotificationChannelAdapter,
} from './notification-channel';
import { OrangeSmsChannel } from './orange-sms.channel';
import { WhatsAppChannel } from './whatsapp.channel';

/** Canaux externes configurés par l'environnement. Un canal sans fournisseur ou sans clés est indisponible. */
@Injectable()
export class NotificationChannels {
  private readonly channels = new Map<ExternalChannel, NotificationChannelAdapter>();

  constructor(@Inject(ENV) env: Env, mail: MailService) {
    this.channels.set('email', new EmailChannel(mail));
    const provider = env.SMS_PROVIDER?.toLowerCase() || '';
    this.channels.set(
      'sms',
      provider === 'orange'
        ? new OrangeSmsChannel({
            clientId: env.ORANGE_SMS_CLIENT_ID || undefined,
            clientSecret: env.ORANGE_SMS_CLIENT_SECRET || undefined,
            sender: env.ORANGE_SMS_SENDER || undefined,
            senderName: env.ORANGE_SMS_SENDER_NAME || undefined,
            apiUrl: env.ORANGE_SMS_API_URL || 'https://api.orange.com',
          })
        : new UnavailableChannel(
            'sms',
            provider
              ? `Fournisseur SMS « ${provider} » non pris en charge (valeur attendue : orange).`
              : 'Aucun fournisseur SMS choisi (SMS_PROVIDER).',
          ),
    );
    this.channels.set(
      'whatsapp',
      new WhatsAppChannel({
        phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || undefined,
        accessToken: env.WHATSAPP_ACCESS_TOKEN || undefined,
        templateName: env.WHATSAPP_TEMPLATE_NAME || undefined,
        language: env.WHATSAPP_TEMPLATE_LANGUAGE || 'fr',
        apiUrl: env.WHATSAPP_API_URL || 'https://graph.facebook.com/v21.0',
      }),
    );
  }

  get(channel: ExternalChannel): NotificationChannelAdapter {
    return this.channels.get(channel)!;
  }

  status(channel: ExternalChannel): ChannelAvailability {
    return this.get(channel).status();
  }

  /** Remplace un canal (tests : fournisseur simulé côté réseau, jamais en production). */
  use(adapter: NotificationChannelAdapter): void {
    this.channels.set(adapter.channel, adapter);
  }
}

class UnavailableChannel implements NotificationChannelAdapter {
  constructor(
    readonly channel: ExternalChannel,
    private readonly reason: string,
  ) {}

  status(): ChannelAvailability {
    return { available: false, reason: this.reason };
  }

  send(): Promise<never> {
    return Promise.reject(new ChannelError(this.reason, true));
  }
}

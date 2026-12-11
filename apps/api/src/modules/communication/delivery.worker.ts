import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { ExternalChannel } from '@educore/validation';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { runWithContext } from '../../core/context/request-context';
import {
  ChannelError,
  type OutboundMessage,
} from '../../integrations/notifications/notification-channel';
import { NotificationChannels } from '../../integrations/notifications/notification-channels';
import { SettingsService } from '../institution/settings.service';
import { emailHtml, retryDelayMs } from './communication.rules';
import { CommunicationRepository } from './communication.repository';
import { CommunicationService } from './communication.service';

const BATCH = 20;
const LOCK_SECONDS = 120;
const LOGO_CID = 'logo-etablissement';

/**
 * File d'envoi des notifications externes (D-70) : réservation en base (FOR UPDATE SKIP LOCKED, sûre avec plusieurs
 * instances), envoi dans le contexte de l'établissement, reprises espacées (1, 5, 15, 60, 180 min), abandon après
 * 6 tentatives ou sur une erreur définitive. Tient lieu de file BullMQ tant que Redis n'est pas déployé.
 */
@Injectable()
export class DeliveryWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DeliveryWorker.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<number>;
  private readonly logos = new Map<string, { content: Buffer | null; at: number }>();

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly repository: CommunicationRepository,
    private readonly channels: NotificationChannels,
    private readonly communication: CommunicationService,
    private readonly settings: SettingsService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.NOTIFICATIONS_POLL_MS <= 0) return;
    this.timer = setInterval(
      () => void this.drain().catch(() => undefined),
      this.env.NOTIFICATIONS_POLL_MS,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Traite les envois dus ; renvoie le nombre d'envois traités (utilisé par les tests). */
  drain(): Promise<number> {
    this.running ??= this.process().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async process(): Promise<number> {
    let done = 0;
    for (;;) {
      const batch = await this.repository.claim(BATCH, LOCK_SECONDS);
      if (batch.length === 0) return done;
      for (const row of batch) {
        await runWithContext({ institutionId: row.institution_id }, async () => {
          await this.sendOne(row.id, row.attempts);
        });
        done += 1;
      }
    }
  }

  private async sendOne(id: string, attempts: number): Promise<void> {
    const d = await this.repository.delivery(id);
    if (!d || d.status !== 'pending') return;
    const channel = d.channel as ExternalChannel;
    const adapter = this.channels.get(channel);
    const state = adapter.status();
    if (!state.available) {
      await this.repository.updateDelivery(id, {
        status: 'skipped',
        lastError: state.reason,
        lockedUntil: null,
      });
      return;
    }
    try {
      const message: OutboundMessage = { to: d.address, name: d.recipientName, text: d.body };
      if (channel === 'email') {
        const institution = await this.repository.institution(d.institutionId);
        const settings = await this.repository.settings();
        const logo = settings?.includeLogo === false ? null : await this.logo(d.institutionId);
        const url = this.communication.url(d.link);
        message.subject = d.subject ?? '';
        message.text = url ? `${d.body}\n\nOuvrir dans EDUCORE : ${url}` : d.body;
        message.html = emailHtml({
          institutionName: institution?.name ?? 'EDUCORE',
          subject: d.subject ?? '',
          body: d.body,
          url,
          logoCid: logo ? LOGO_CID : null,
        });
        if (logo) {
          message.attachments = [
            { filename: 'logo', content: logo.content, cid: LOGO_CID, contentType: logo.type },
          ];
        }
      }
      const { providerMessageId } = await adapter.send(message);
      await this.repository.updateDelivery(id, {
        status: 'sent',
        sentAt: new Date(),
        providerMessageId,
        lastError: null,
        lockedUntil: null,
      });
    } catch (error) {
      const permanent = error instanceof ChannelError && error.permanent;
      const delay = permanent ? null : retryDelayMs(attempts);
      const text = (error as Error).message.slice(0, 1000);
      await this.repository.updateDelivery(id, {
        status: delay === null ? 'failed' : 'pending',
        lastError: text,
        lockedUntil: null,
        ...(delay !== null ? { nextAttemptAt: new Date(Date.now() + delay) } : {}),
      });
      this.logger.warn(
        `Envoi ${channel} ${id} ${delay === null ? 'abandonné' : 'à reprendre'} (tentative ${attempts}) : ${text}`,
      );
    }
  }

  /** Logo de l'établissement (cache de 10 minutes), ou null s'il n'y en a pas. */
  private async logo(institutionId: string): Promise<{ content: Buffer; type: string } | null> {
    const cached = this.logos.get(institutionId);
    let content = cached && Date.now() - cached.at < 600_000 ? cached.content : undefined;
    if (content === undefined) {
      try {
        const file = await this.settings.image('logo');
        content = file.buffer;
      } catch {
        content = null;
      }
      this.logos.set(institutionId, { content, at: Date.now() });
    }
    if (!content) return null;
    const type =
      content[0] === 0x89 ? 'image/png' : content[0] === 0xff ? 'image/jpeg' : 'image/svg+xml';
    return { content, type };
  }
}

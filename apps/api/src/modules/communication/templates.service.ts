import { HttpStatus, Injectable } from '@nestjs/common';
import type { NotificationChannel, Prisma } from '@educore/database';
import { renderTemplate, unknownVariables } from '@educore/shared';
import {
  COMMUNICATION_EVENTS,
  COMMUNICATION_EVENT_KEYS,
  type CommunicationEventDto,
  type CommunicationEventKey,
  type CommunicationSettingsDto,
  type CommunicationSettingsInput,
  type DeliveryDto,
  type DeliveryListQuery,
  type ExternalChannel,
  type NotificationChannelKey,
  type NotificationTemplateDto,
  type NotificationTemplateInput,
  type PaginatedResult,
  type PreferenceRowDto,
  type PreferencesInput,
  type TemplatePreviewDto,
  type TemplatePreviewInput,
  isCommunicationEvent,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { CommunicationAudit } from './communication.permissions';
import { CommunicationRepository } from './communication.repository';
import { channelEnabled } from './communication.rules';
import { CommunicationService } from './communication.service';

type Def = (typeof COMMUNICATION_EVENTS)[CommunicationEventKey];

function channelsOf(def: Def): NotificationChannelKey[] {
  return Object.keys(def.defaults) as NotificationChannelKey[];
}

function badRequest(code: string, message: string, details?: unknown): ApiException {
  return new ApiException(HttpStatus.BAD_REQUEST, code, message, details);
}

/**
 * Modèles, réglages, préférences et journal des envois du module 16 (D-69, D-70). Les modèles par défaut vivent dans
 * le catalogue (packages/validation) ; l'établissement les remplace événement par événement et canal par canal.
 */
@Injectable()
export class CommunicationTemplatesService {
  constructor(
    private readonly repository: CommunicationRepository,
    private readonly communication: CommunicationService,
    private readonly audit: AuditService,
  ) {}

  private event(key: string): Def {
    if (!isCommunicationEvent(key)) throw notFound('Événement de notification introuvable.');
    return COMMUNICATION_EVENTS[key];
  }

  private channel(def: Def, channel: string): NotificationChannelKey {
    if (!channelsOf(def).includes(channel as NotificationChannelKey)) {
      throw notFound('Ce canal n’existe pas pour cet événement.');
    }
    return channel as NotificationChannelKey;
  }

  async events(): Promise<CommunicationEventDto[]> {
    const rows = await this.repository.templates();
    const authors = new Map(
      (await this.repository.users(rows.map((r) => r.updatedById ?? ''))).map((u) => [
        u.id,
        `${u.firstName} ${u.lastName}`,
      ]),
    );
    return COMMUNICATION_EVENT_KEYS.map((key) => {
      const def = COMMUNICATION_EVENTS[key];
      return {
        key,
        label: def.label,
        description: def.description,
        audience: def.audience,
        group: def.group,
        mandatory: def.mandatory,
        variables: def.variables,
        templates: channelsOf(def).map((channel) => {
          const fallback = def.defaults[channel as keyof typeof def.defaults] as {
            subject?: string;
            body: string;
          };
          const row = rows.find((r) => r.eventKey === key && r.channel === channel);
          return {
            eventKey: key,
            channel,
            subject: row ? row.subject : (fallback.subject ?? null),
            body: row ? row.body : fallback.body,
            active: row ? row.active : (def.defaultChannels as readonly string[]).includes(channel),
            customized: !!row,
            updatedAt: row ? row.updatedAt.toISOString() : null,
            updatedBy: row?.updatedById ? (authors.get(row.updatedById) ?? null) : null,
          } satisfies NotificationTemplateDto;
        }),
      };
    });
  }

  async saveTemplate(
    eventKey: string,
    channelKey: string,
    input: NotificationTemplateInput,
  ): Promise<CommunicationEventDto> {
    const def = this.event(eventKey);
    const channel = this.channel(def, channelKey);
    const allowed = def.variables.map((v) => v.key);
    const unknown = unknownVariables(`${input.subject ?? ''}\n${input.body}`, allowed);
    if (unknown.length > 0) {
      throw badRequest(
        'UNKNOWN_TEMPLATE_VARIABLES',
        `Variable(s) inconnue(s) pour cet événement : ${unknown.map((v) => `{{${v}}}`).join(', ')}.`,
        [
          {
            path: 'body',
            message: `Variable(s) inconnue(s) : ${unknown.map((v) => `{{${v}}}`).join(', ')}.`,
          },
        ],
      );
    }
    if (channel === 'email' && !input.subject) {
      throw badRequest('VALIDATION_ERROR', 'L’objet de l’e-mail est obligatoire.', [
        { path: 'subject', message: 'L’objet de l’e-mail est obligatoire.' },
      ]);
    }
    if (def.mandatory && channel === 'in_app' && !input.active) {
      throw badRequest(
        'MANDATORY_CHANNEL',
        'La notification interne d’un événement obligatoire ne peut pas être désactivée.',
      );
    }
    const before = (await this.repository.templatesOf(eventKey)).find((r) => r.channel === channel);
    const data = {
      subject: channel === 'email' || channel === 'in_app' ? (input.subject ?? null) : null,
      body: input.body,
      active: input.active,
      updatedById: currentUserId(),
    };
    await this.repository.upsertTemplate(
      currentInstitutionId(),
      eventKey,
      channel as NotificationChannel,
      data,
    );
    await this.audit.log({
      action: CommunicationAudit.templateUpdated,
      entity: 'notification_template',
      entityId: `${eventKey}:${channel}`,
      before: before ? { subject: before.subject, body: before.body, active: before.active } : null,
      after: { subject: data.subject, body: data.body, active: data.active },
    });
    return (await this.events()).find((e) => e.key === eventKey)!;
  }

  async resetTemplate(eventKey: string, channelKey: string): Promise<CommunicationEventDto> {
    const def = this.event(eventKey);
    const channel = this.channel(def, channelKey);
    const r = await this.repository.deleteTemplate(eventKey, channel as NotificationChannel);
    if (r.count > 0) {
      await this.audit.log({
        action: CommunicationAudit.templateReset,
        entity: 'notification_template',
        entityId: `${eventKey}:${channel}`,
      });
    }
    return (await this.events()).find((e) => e.key === eventKey)!;
  }

  async preview(
    eventKey: string,
    channelKey: string,
    input: TemplatePreviewInput,
  ): Promise<TemplatePreviewDto> {
    const def = this.event(eventKey);
    const channel = this.channel(def, channelKey);
    const allowed = def.variables.map((v) => v.key);
    const settings = await this.repository.settings();
    const institution = await this.repository.institution(currentInstitutionId());
    const values: Record<string, string> = Object.fromEntries(
      def.variables.map((v) => [v.key, v.example]),
    );
    if (institution) values.etablissement = institution.name;
    const body = renderTemplate(input.body, values)
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return {
      subject: input.subject ? renderTemplate(input.subject, values) : null,
      body: channel === 'email' && settings?.signature ? `${body}\n\n${settings.signature}` : body,
      unknown: unknownVariables(`${input.subject ?? ''}\n${input.body}`, allowed),
    };
  }

  // ─── Réglages ───

  async settings(): Promise<CommunicationSettingsDto> {
    const row = await this.repository.settings();
    return {
      signature: row?.signature ?? null,
      includeLogo: row?.includeLogo ?? true,
      channels: this.communication.channelStatuses(),
    };
  }

  async saveSettings(input: CommunicationSettingsInput): Promise<CommunicationSettingsDto> {
    const before = await this.repository.settings();
    const data = {
      signature: input.signature ?? null,
      includeLogo: input.includeLogo,
      updatedById: currentUserId(),
    };
    await this.repository.upsertSettings(currentInstitutionId(), data);
    await this.audit.log({
      action: CommunicationAudit.settingsUpdated,
      entity: 'communication_settings',
      before: before ? { signature: before.signature, includeLogo: before.includeLogo } : null,
      after: { signature: data.signature, includeLogo: data.includeLogo },
    });
    return this.settings();
  }

  // ─── Préférences de l'utilisateur connecté ───

  async preferences(): Promise<PreferenceRowDto[]> {
    const userId = currentUserId()!;
    const [templates, prefs] = await Promise.all([
      this.repository.templates(),
      this.repository.preferences([userId]),
    ]);
    const available = this.communication.available();
    return COMMUNICATION_EVENT_KEYS.map((key) => {
      const def = COMMUNICATION_EVENTS[key];
      const channels = channelsOf(def)
        .filter((c) => c === 'in_app' || available.has(c as ExternalChannel))
        .filter((c) =>
          channelEnabled(
            def,
            templates.find((t) => t.eventKey === key && t.channel === c),
            c,
          ),
        )
        .map((channel) => ({
          channel,
          enabled: def.mandatory
            ? true
            : (prefs.find((p) => p.eventKey === key && p.channel === channel)?.enabled ?? true),
        }));
      return {
        eventKey: key,
        label: def.label,
        description: def.description,
        group: def.group,
        mandatory: def.mandatory,
        channels,
      };
    }).filter((row) => row.channels.length > 0);
  }

  async savePreferences(input: PreferencesInput): Promise<PreferenceRowDto[]> {
    const rows = input.preferences.filter((p) => {
      const def = COMMUNICATION_EVENTS[p.eventKey as CommunicationEventKey];
      return !def.mandatory && channelsOf(def).includes(p.channel);
    });
    await this.repository.savePreferences(
      currentInstitutionId(),
      currentUserId()!,
      rows.map((r) => ({ ...r, channel: r.channel as NotificationChannel })),
    );
    return this.preferences();
  }

  // ─── Journal des envois ───

  async deliveries(query: DeliveryListQuery): Promise<PaginatedResult<DeliveryDto>> {
    const where: Prisma.NotificationDeliveryWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;
    if (query.eventKey) where.eventKey = query.eventKey;
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: fromIsoDate(query.from) } : {}),
        ...(query.to ? { lt: new Date(fromIsoDate(query.to).getTime() + 86_400_000) } : {}),
      };
    }
    if (query.q) {
      where.OR = [
        { recipientName: { contains: query.q, mode: 'insensitive' } },
        { address: { contains: query.q, mode: 'insensitive' } },
        { subject: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.deliveries(where, skip, take);
    return paginated(
      rows.map((r) => ({
        id: r.id,
        eventKey: r.eventKey,
        eventLabel: isCommunicationEvent(r.eventKey)
          ? COMMUNICATION_EVENTS[r.eventKey].label
          : r.eventKey,
        channel: r.channel as ExternalChannel,
        recipientName: r.recipientName,
        address: r.address,
        subject: r.subject,
        body: r.body,
        status: r.status,
        attempts: r.attempts,
        lastError: r.lastError,
        nextAttemptAt: r.status === 'pending' ? r.nextAttemptAt.toISOString() : null,
        sentAt: r.sentAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      query,
    );
  }

  async retry(id: string): Promise<{ id: string }> {
    const row = await this.repository.delivery(id);
    if (!row) throw notFound('Envoi introuvable.');
    const count = await this.repository.requeue(id);
    if (count === 0) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'DELIVERY_NOT_RETRYABLE',
        'Seul un envoi en échec ou non envoyé peut être relancé.',
      );
    }
    await this.audit.log({
      action: CommunicationAudit.deliveryRetried,
      entity: 'notification_delivery',
      entityId: id,
      before: { status: row.status, attempts: row.attempts, lastError: row.lastError },
    });
    return { id };
  }
}

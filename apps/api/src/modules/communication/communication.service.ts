import { Inject, Injectable } from '@nestjs/common';
import type { NotificationChannel, TenantTransactionClient } from '@educore/database';
import { renderTemplate, smsText, toE164, type TemplateValues } from '@educore/shared';
import {
  COMMUNICATION_EVENTS,
  EXTERNAL_CHANNELS,
  NOTIFICATION_CHANNEL_LABELS,
  type ChannelStatusDto,
  type CommunicationEventKey,
  type ExternalChannel,
  type NotificationChannelKey,
} from '@educore/validation';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { currentInstitutionId } from '../../core/common';
import { NotificationChannels } from '../../integrations/notifications/notification-channels';
import { NotificationsService } from '../notifications/notifications.service';
import { selectChannels, type TemplateState } from './communication.rules';
import { CommunicationRepository, type StudentAudienceRow } from './communication.repository';

/** Destinataire d'un envoi : compte (notification interne) et/ou coordonnées (e-mail, téléphone). */
export interface Recipient {
  userId?: string | null;
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  /** Variables propres à ce destinataire (ex. étudiant concerné pour un tuteur). */
  values?: TemplateValues;
  /** Lien propre à ce destinataire (portail étudiant, parent ou enseignant) ; à défaut, celui de l'envoi. */
  link?: string | null;
}

/**
 * Autorisation du lien tuteur qu'exige l'information (D-72) : finances, résultats, présences ; null : tous les
 * tuteurs (inscription) ; 'student_only' : l'étudiant seul (document personnel).
 */
export type GuardianFlag = 'finance' | 'results' | 'attendance' | null | 'student_only';

/** Rubriques des portails étudiant et parent vers lesquelles mènent les notifications (module 17). */
export type PortalSection =
  '' | 'notes' | 'absences' | 'finances' | 'documents' | 'emploi-du-temps' | 'cours';

export interface DispatchInput {
  eventKey: CommunicationEventKey;
  recipients: Recipient[];
  values?: TemplateValues;
  /** Chemin interne de l'écran concerné (notification et bouton de l'e-mail). */
  link?: string | null;
  sourceId?: string | null;
  /** Annonce : canaux externes choisis à la publication, notification interne forcée. */
  restrictTo?: readonly ExternalChannel[];
  forceInApp?: boolean;
}

export interface DispatchResult {
  /** Destinataires joints par au moins un canal. */
  reached: number;
  channels: NotificationChannelKey[];
  notifications: number;
  deliveries: number;
  /** Comptes joints par une notification interne. */
  userIds: string[];
}

/**
 * Contrat public du module 16 : tout envoi lié à un événement passe ici. Rend les modèles de l'établissement (ou
 * ceux par défaut), applique canaux actifs, disponibilité des fournisseurs et préférences, crée les notifications
 * internes et met en file les envois externes, dans la transaction de l'appelant : rien ne part si elle est annulée.
 */
@Injectable()
export class CommunicationService {
  constructor(
    private readonly repository: CommunicationRepository,
    private readonly notifications: NotificationsService,
    private readonly channels: NotificationChannels,
    @Inject(ENV) private readonly env: Env,
  ) {}

  available(): Set<ExternalChannel> {
    return new Set(EXTERNAL_CHANNELS.filter((c) => this.channels.status(c).available));
  }

  channelStatuses(): ChannelStatusDto[] {
    return [
      {
        channel: 'in_app',
        label: NOTIFICATION_CHANNEL_LABELS.in_app,
        available: true,
        reason: null,
      },
      ...EXTERNAL_CHANNELS.map((channel) => ({
        channel,
        label: NOTIFICATION_CHANNEL_LABELS[channel],
        ...this.channels.status(channel),
      })),
    ];
  }

  /** Envoi hors de toute transaction de l'appelant (ouvre la sienne). */
  dispatchNow(input: DispatchInput): Promise<DispatchResult> {
    return this.repository.tx((tx) => this.dispatch(tx, input));
  }

  /** Responsables : comptes actifs détenant `permission` en droit complet au niveau de l'établissement. */
  async staffWith(permission: string, tx?: TenantTransactionClient): Promise<Recipient[]> {
    const ids = await this.repository.usersWithPermission(currentInstitutionId(), permission, tx);
    return (await this.repository.users(ids, tx)).map((u) => ({
      userId: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
    }));
  }

  /** Envoi à des étudiants et à leurs tuteurs autorisés (`flag`), dans une transaction propre. */
  dispatchToStudents(
    studentIds: string[],
    flag: GuardianFlag,
    input: Omit<DispatchInput, 'recipients'>,
  ): Promise<DispatchResult> {
    return this.repository.tx(async (tx) =>
      this.dispatch(tx, {
        ...input,
        recipients: await this.studentRecipients(tx, studentIds, flag),
      }),
    );
  }

  async dispatch(tx: TenantTransactionClient, input: DispatchInput): Promise<DispatchResult> {
    const def = COMMUNICATION_EVENTS[input.eventKey];
    const institutionId = currentInstitutionId();
    const [rows, settings, institution] = await Promise.all([
      this.repository.templatesOf(input.eventKey, tx),
      this.repository.settings(tx),
      this.repository.institution(institutionId, tx),
    ]);
    const templates: Partial<
      Record<NotificationChannelKey, TemplateState & { subject: string | null; body: string }>
    > = {};
    for (const r of rows) templates[r.channel] = r;

    const recipients = dedupe(input.recipients);
    const userIds = recipients.map((r) => r.userId).filter((id): id is string => !!id);
    const prefs = new Map<string, Partial<Record<NotificationChannelKey, boolean>>>();
    for (const p of await this.repository.preferences(userIds, input.eventKey, tx)) {
      prefs.set(p.userId, { ...prefs.get(p.userId), [p.channel]: p.enabled });
    }
    const available = this.available();
    const shared: TemplateValues = { etablissement: institution?.name ?? '', ...input.values };
    const content = (channel: NotificationChannelKey) => {
      const custom = templates[channel];
      const fallback = def.defaults[channel] as { subject?: string; body: string };
      return custom
        ? { subject: custom.subject ?? fallback.subject ?? null, body: custom.body }
        : { subject: fallback.subject ?? null, body: fallback.body };
    };

    const inApp: Parameters<NotificationsService['notifyEach']>[0] = [];
    const deliveries: {
      institutionId: string;
      eventKey: string;
      channel: NotificationChannel;
      userId: string | null;
      recipientName: string;
      address: string;
      subject: string | null;
      body: string;
      link: string | null;
      sourceId: string | null;
    }[] = [];
    const seen = new Set<string>();
    const used = new Set<NotificationChannelKey>();
    const reached = new Set<Recipient>();
    for (const r of recipients) {
      const email = r.email?.trim().toLowerCase() || null;
      const phone = toE164(r.phone);
      const chosen = selectChannels({
        def,
        templates,
        available,
        preferences: (r.userId && prefs.get(r.userId)) || {},
        contact: { userId: r.userId ?? null, email, phone },
        restrictTo: input.restrictTo,
        forceInApp: input.forceInApp,
      });
      const values: TemplateValues = {
        ...shared,
        prenom: r.firstName,
        nom: r.lastName.toUpperCase(),
        ...r.values,
      };
      const name = `${r.firstName} ${r.lastName.toUpperCase()}`.trim();
      for (const channel of chosen) {
        const address = channel === 'in_app' ? r.userId! : channel === 'email' ? email! : phone!;
        const key = `${channel}:${address}`;
        if (seen.has(key)) continue;
        seen.add(key);
        used.add(channel);
        reached.add(r);
        const t = content(channel);
        const subject = t.subject ? renderTemplate(t.subject, values).trim() : null;
        const body = renderTemplate(t.body, values)
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        if (channel === 'in_app') {
          inApp.push({
            userId: address,
            category: input.eventKey,
            title: (subject || def.label).slice(0, 200),
            body: body || null,
            link: r.link !== undefined ? r.link : (input.link ?? null),
          });
          continue;
        }
        deliveries.push({
          institutionId,
          eventKey: input.eventKey,
          channel,
          userId: r.userId ?? null,
          recipientName: name,
          address,
          subject: channel === 'email' ? subject || def.label : null,
          body:
            channel === 'email'
              ? settings?.signature
                ? `${body}\n\n${settings.signature}`
                : body
              : channel === 'sms'
                ? smsText(body)
                : body,
          link: r.link !== undefined ? r.link : (input.link ?? null),
          sourceId: input.sourceId ?? null,
        });
      }
    }
    await this.notifications.notifyEach(inApp, tx);
    if (deliveries.length > 0) await this.repository.createDeliveries(tx, deliveries);
    return {
      reached: reached.size,
      channels: [...used],
      notifications: inApp.length,
      deliveries: deliveries.length,
      userIds: inApp.map((i) => i.userId),
    };
  }

  /**
   * Étudiants et, selon le sujet, leurs tuteurs autorisés (finances, résultats, présences ; tous pour l'inscription,
   * aucun pour un document personnel). Chacun reçoit `etudiant` et `matricule` de l'étudiant concerné.
   */
  async studentRecipients(
    tx: TenantTransactionClient,
    studentIds: string[],
    flag: GuardianFlag,
    /** Rubrique des portails (module 17) : `notes` → /etudiant/notes et /parent/notes?enfant=… ; '' : accueil. */
    section?: PortalSection,
  ): Promise<Recipient[]> {
    const students = await this.repository.studentAudience(studentIds, tx);
    const path = section ? `/${section}` : '';
    const allowed = (g: StudentAudienceRow['guardians'][number]) =>
      g.guardian.deletedAt === null &&
      (flag === null ||
        (flag === 'finance' && g.canViewFinance) ||
        (flag === 'results' && g.canViewResults) ||
        (flag === 'attendance' && g.canViewAttendance));
    const users = await this.repository.users(
      [
        ...students.map((s) => s.userId ?? ''),
        ...students.flatMap((s) => s.guardians.map((g) => g.guardian.userId ?? '')),
      ],
      tx,
    );
    const emails = new Map(users.map((u) => [u.id, u.email]));
    const out: Recipient[] = [];
    for (const s of students) {
      const values = {
        etudiant: `${s.firstName} ${s.lastName.toUpperCase()}`,
        matricule: s.matricule,
      };
      out.push({
        userId: s.userId,
        firstName: s.firstName,
        lastName: s.lastName,
        email: s.email ?? (s.userId ? emails.get(s.userId) : null),
        phone: s.phone,
        values,
        ...(section !== undefined ? { link: `/etudiant${path}` } : {}),
      });
      if (flag === 'student_only') continue;
      for (const g of s.guardians.filter(allowed)) {
        out.push({
          userId: g.guardian.userId,
          firstName: g.guardian.firstName,
          lastName: g.guardian.lastName,
          email: g.guardian.email ?? (g.guardian.userId ? emails.get(g.guardian.userId) : null),
          phone: g.guardian.phone,
          values,
          ...(section !== undefined ? { link: `/parent${path}?enfant=${s.id}` } : {}),
        });
      }
    }
    return out;
  }

  /** Adresse publique d'un écran interne (bouton des e-mails). */
  url(link: string | null): string | null {
    return link ? new URL(link, this.env.APP_URL).toString() : null;
  }
}

/** Un même destinataire (compte, e-mail ou téléphone) n'est compté qu'une fois ; le premier l'emporte. */
function dedupe(recipients: Recipient[]): Recipient[] {
  const out: Recipient[] = [];
  const keys = new Set<string>();
  for (const r of recipients) {
    const ids = [
      r.userId ? `u:${r.userId}` : null,
      !r.userId && r.email ? `e:${r.email.trim().toLowerCase()}` : null,
      !r.userId && !r.email && r.phone ? `p:${r.phone}` : null,
    ].filter((k): k is string => !!k);
    if (ids.length === 0 || ids.some((k) => keys.has(k))) continue;
    for (const k of ids) keys.add(k);
    out.push(r);
  }
  return out;
}

import type {
  CommunicationEventDef,
  ExternalChannel,
  NotificationChannelKey,
} from '@educore/validation';
import { emailLayout } from '../../core/mail/layout';

/**
 * Règles du module 16, sans accès à la base : choix des canaux d'un destinataire, reprises, mise en page des
 * e-mails.
 */

export interface TemplateState {
  active: boolean;
}

/** Canal actif pour l'événement : modèle personnalisé (actif ou non), sinon canaux par défaut du catalogue. */
export function channelEnabled(
  def: Pick<CommunicationEventDef, 'defaultChannels'>,
  template: TemplateState | undefined,
  channel: NotificationChannelKey,
): boolean {
  return template ? template.active : def.defaultChannels.includes(channel);
}

export interface ChannelChoice {
  def: Pick<CommunicationEventDef, 'defaultChannels' | 'mandatory'>;
  templates: Partial<Record<NotificationChannelKey, TemplateState>>;
  /** Canaux externes disponibles (fournisseur configuré). */
  available: ReadonlySet<ExternalChannel>;
  /** Préférences du destinataire (false = refusé) ; ignorées si l'événement est obligatoire. */
  preferences: Partial<Record<NotificationChannelKey, boolean>>;
  contact: { userId: string | null; email: string | null; phone: string | null };
  /** Annonce : seuls ces canaux externes, choisis à la publication. */
  restrictTo?: readonly ExternalChannel[];
  /** Annonce : la notification interne part toujours. */
  forceInApp?: boolean;
}

/** Canaux par lesquels joindre un destinataire pour un événement. */
export function selectChannels(choice: ChannelChoice): NotificationChannelKey[] {
  const out: NotificationChannelKey[] = [];
  const allowedByUser = (c: NotificationChannelKey) =>
    choice.def.mandatory || choice.preferences[c] !== false;
  if (choice.contact.userId) {
    const enabled =
      choice.forceInApp || channelEnabled(choice.def, choice.templates.in_app, 'in_app');
    if (enabled && (choice.forceInApp || allowedByUser('in_app'))) out.push('in_app');
  }
  const address: Record<ExternalChannel, string | null> = {
    email: choice.contact.email,
    sms: choice.contact.phone,
    whatsapp: choice.contact.phone,
  };
  for (const c of ['email', 'sms', 'whatsapp'] as const) {
    if (!address[c] || !choice.available.has(c)) continue;
    if (
      choice.restrictTo
        ? !choice.restrictTo.includes(c)
        : !channelEnabled(choice.def, choice.templates[c], c)
    ) {
      continue;
    }
    if (!allowedByUser(c)) continue;
    out.push(c);
  }
  return out;
}

/** Attente avant la tentative suivante (1, 5, 15, 60, 180 min) ; null : abandon après 6 tentatives. */
export const MAX_DELIVERY_ATTEMPTS = 6;
const DELAYS_MIN = [1, 5, 15, 60, 180];
export function retryDelayMs(attempts: number): number | null {
  if (attempts >= MAX_DELIVERY_ATTEMPTS) return null;
  return DELAYS_MIN[Math.min(Math.max(attempts, 1), DELAYS_MIN.length) - 1]! * 60_000;
}

export { escapeHtml } from '../../core/mail/layout';

/** E-mail HTML au gabarit commun d'EDUCORE (en-tête violet nuit, logo, carte, bouton, signature). */
export function emailHtml(input: {
  institutionName: string;
  subject: string;
  body: string;
  url?: string | null;
  logoCid?: string | null;
}): string {
  return emailLayout({
    brand: input.institutionName,
    logoCid: input.logoCid,
    title: input.subject,
    greeting: false,
    paragraphs: input.body
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean),
    action: input.url ? { label: 'Ouvrir dans EDUCORE', url: input.url } : null,
  });
}

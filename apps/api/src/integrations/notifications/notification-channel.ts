import type { ExternalChannel } from '@educore/validation';

/** Message prêt à partir sur un canal externe. */
export interface OutboundMessage {
  /** Adresse e-mail ou numéro E.164. */
  to: string;
  name?: string | null;
  subject?: string | null;
  text: string;
  html?: string;
  attachments?: { filename: string; content: Buffer; cid: string; contentType: string }[];
}

export interface ChannelAvailability {
  available: boolean;
  reason: string | null;
}

/** Adaptateur d'un canal (module 16) ; les secrets viennent de l'environnement, jamais de la base. */
export interface NotificationChannelAdapter {
  readonly channel: ExternalChannel;
  status(): ChannelAvailability;
  /** Envoie ; lève `ChannelError` (définitive ou non) en cas d'échec. Renvoie l'identifiant du fournisseur. */
  send(message: OutboundMessage): Promise<{ providerMessageId: string | null }>;
}

/** Échec d'envoi ; `permanent` : inutile de réessayer (adresse refusée, canal non configuré). */
export class ChannelError extends Error {
  constructor(
    message: string,
    readonly permanent = false,
  ) {
    super(message);
    this.name = 'ChannelError';
  }
}

/** Réponse HTTP d'un fournisseur : 4xx (hors 408, 429) = définitif, le reste = réessayable. */
export function httpFailure(provider: string, status: number, detail: string): ChannelError {
  const permanent = status >= 400 && status < 500 && status !== 408 && status !== 429;
  return new ChannelError(
    `${provider} : HTTP ${status}${detail ? ` — ${detail.slice(0, 300)}` : ''}`,
    permanent,
  );
}

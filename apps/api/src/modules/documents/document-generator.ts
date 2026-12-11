import type { InstitutionSettings, SignatoryDto } from '@educore/validation';
import type { PageFormat } from './pdf-renderer';

/** Contexte commun à tous les modèles : établissement (en-tête), signataire, date d'émission. */
export interface DocumentContext {
  institution: InstitutionSettings;
  /** Logo en data URI (embarqué : le rendu se fait sans accès réseau). */
  logoDataUri: string | null;
  signatory:
    (Pick<SignatoryDto, 'fullName' | 'title'> & { signatureDataUri: string | null }) | null;
  issuedOn: Date;
}

/** Modèle de document : produit le corps HTML (échappé) à partir des données. */
export interface DocumentTemplate<D = Record<string, unknown>> {
  key: string;
  title: (data: D) => string;
  body: (data: D, context: DocumentContext) => string;
  /** Signature du signataire principal en bas de page. */
  signed?: boolean;
  format?: PageFormat;
}

export interface DocumentRequest<D = Record<string, unknown>> {
  template: string;
  data: D;
  fileName: string;
}

export interface GeneratedDocument {
  buffer: Buffer;
  fileName: string;
  mimeType: 'application/pdf';
}

/**
 * Générateur de documents (prompt 06) : les modules demandent un document par la clé de son modèle. Aujourd'hui,
 * modèles déclarés en code par chaque module ; le module 08 ajoute les modèles personnalisables en base, la
 * numérotation, l'empreinte et le QR de vérification sans changer les appelants.
 */
export interface DocumentGenerator {
  register(template: DocumentTemplate<never>): void;
  generate<D>(request: DocumentRequest<D>): Promise<GeneratedDocument>;
}

/** Échappe une valeur insérée dans un modèle HTML. */
export function esc(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Date en toutes lettres, fuseau de l'établissement : « 12 décembre 2026 ». */
export function longDate(value: Date | string, timeZone = 'Africa/Dakar'): string {
  const date = typeof value === 'string' ? new Date(`${value.slice(0, 10)}T12:00:00Z`) : value;
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  });
}

/** Montant FCFA : « 25 000 FCFA ». */
export function fcfa(value: string | number | bigint): string {
  const n = typeof value === 'string' ? BigInt(value) : BigInt(value);
  return `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')} FCFA`;
}

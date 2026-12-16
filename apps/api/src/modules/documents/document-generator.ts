import type {
  DocumentTemplateVariable,
  InstitutionSettings,
  SignatoryDto,
} from '@educore/validation';
import type { PageFormat } from './pdf-renderer';

/** Contexte commun à tous les modèles : établissement (en-tête), signataire, date d'émission. */
export interface DocumentContext {
  institution: InstitutionSettings;
  /** Logo en data URI (embarqué : le rendu se fait sans accès réseau). */
  logoDataUri: string | null;
  /** Fonds de carte de l'établissement (recto, verso), chargés pour les modèles qui les demandent (D-99). */
  cardFrontDataUri?: string | null;
  cardBackDataUri?: string | null;
  signatory:
    | (Pick<SignatoryDto, 'fullName' | 'title' | 'qualification'> & {
        signatureDataUri: string | null;
        stampDataUri?: string | null;
      })
    | null;
  issuedOn: Date;
  /** Document officiel émis : numéro, lien de vérification et QR (absent pour un simple export). */
  verification?: DocumentVerification | null;
}

export interface DocumentVerification {
  number: string;
  url: string;
  qrDataUri: string;
}

/** Texte d'un modèle personnalisable (D-30) : HTML avec variables {{…}} (voir template-language.ts). */
export interface TemplateSource {
  title: string;
  body: string;
  css?: string;
}

/**
 * Modèle de document. Deux formes :
 *  - `body` : corps HTML produit par le code du module (lettres d'admission, exports…) ;
 *  - `source` : texte par défaut personnalisable par l'établissement (certificats, cartes), avec ses `variables`
 *    et un jeu de données d'exemple pour l'aperçu.
 */
export interface DocumentTemplate<D = Record<string, unknown>> {
  key: string;
  /** Nom affiché dans l'écran des modèles. */
  label?: string;
  title: (data: D) => string;
  body?: (data: D, context: DocumentContext) => string;
  source?: TemplateSource;
  variables?: DocumentTemplateVariable[];
  sample?: () => D;
  /** Signature du signataire principal en bas de page. */
  signed?: boolean;
  /**
   * Page entière (relevés, attestations reproduisant le modèle de l'établissement) : aucun en-tête ni pied
   * EDUCORE ; le texte du modèle construit toute la page avec `images.logo`, `images.signature`, `images.qr`,
   * `document.number`… (D-53).
   */
  fullPage?: boolean;
  format?: PageFormat;
  /** Fonds de carte de l'établissement à charger (`images.cardFront`, `images.cardBack`), D-99. */
  cardBackgrounds?: boolean;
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

/** Demande d'émission d'un document officiel (registre, numéro, empreinte, QR). */
export interface IssueRequest<D = Record<string, unknown>> extends DocumentRequest<D> {
  studentId?: string | null;
  holderName: string;
  /** Date de fin de validité (AAAA-MM-JJ), ex. fin de l'année académique pour une carte. */
  validUntil?: string | null;
  batchId?: string | null;
  /** Numéro déjà attribué par le module (ex. numéro de reçu) ; sinon séquence « document ». */
  number?: string;
  /**
   * Prévenir l'étudiant (événement `documents.issued`, notification du module 16) : relevé, attestation ou diplôme
   * émis par l'établissement ; pas quand l'étudiant télécharge lui-même son document.
   */
  notifyHolder?: boolean;
}

export interface IssuedDocument {
  id: string;
  number: string;
  verificationCode: string;
  verificationUrl: string;
  sha256: string;
  file: GeneratedDocument;
}

/**
 * Générateur de documents (contrat public du module 08) : les modules déclarent leurs modèles par une clé, puis
 *  - `generate` produit un PDF non enregistré (accusé de réception, export…) ;
 *  - `issue` émet un document officiel : numéro unique, données figées, empreinte SHA-256, QR de vérification.
 */
export interface DocumentGenerator {
  register(template: DocumentTemplate<never>): void;
  generate<D>(request: DocumentRequest<D>): Promise<GeneratedDocument>;
  issue<D>(request: IssueRequest<D>): Promise<IssuedDocument>;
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

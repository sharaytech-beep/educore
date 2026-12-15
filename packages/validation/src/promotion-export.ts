import { z } from 'zod';

/**
 * Export Excel d'une promotion (docs/modules/24-import-promotions.md) : un onglet par semestre du cursus, puis les
 * attestations de réussite et les diplômes, au format de l'établissement. Noms d'onglets, en-têtes et « titres de
 * fichier » sont des motifs réglés par l'établissement ; rien n'est propre à une école dans le code.
 */

/** Colonnes d'identité (onglets de semestre) et colonnes des onglets d'attestations et de diplômes. */
export const PROMOTION_PERSON_VALUES = [
  'index',
  'title',
  'matricule',
  'firstName',
  'lastName',
  'identityLine',
  'number',
  'cursusDecision',
  'cursusAverage',
  'cursusMention',
  'concerned',
] as const;
export type PromotionPersonValue = (typeof PROMOTION_PERSON_VALUES)[number];

export const PROMOTION_PERSON_LABELS: Record<PromotionPersonValue, string> = {
  index: 'N° de ligne',
  title: 'Titre du fichier',
  matricule: 'Matricule',
  firstName: 'Prénom',
  lastName: 'Nom',
  identityLine: 'Ligne d’identité',
  number: 'N° du document',
  cursusDecision: 'Décision du cursus',
  cursusAverage: 'Moyenne de cursus',
  cursusMention: 'Mention de cursus',
  concerned: '« l’intéressé(e) »',
};

/** Colonnes répétées pour chaque UE (après les colonnes de ses EC). */
export const PROMOTION_UNIT_VALUES = [
  'subjectMark',
  'subjectWeighted',
  'unitMark',
  'unitWeighted',
  'firstSession',
  'retake',
  'mark',
  'credits',
  'decision',
] as const;
export type PromotionUnitValue = (typeof PROMOTION_UNIT_VALUES)[number];

export const PROMOTION_UNIT_LABELS: Record<PromotionUnitValue, string> = {
  subjectMark: 'Moyenne des EC (composante de matière)',
  subjectWeighted: 'Moyenne des EC pondérée (part dans l’UE)',
  unitMark: 'Examen de l’UE (composante d’UE)',
  unitWeighted: 'Examen de l’UE pondéré (part dans l’UE)',
  firstSession: 'Note de 1re session',
  retake: 'Rattrapage retenu',
  mark: 'Note de l’UE',
  credits: 'Crédits acquis',
  decision: 'Décision de l’UE',
};

/** Fin de ligne : résultats du semestre (chaque onglet) et de l'année (dernier semestre de l'année). */
export const PROMOTION_RESULT_VALUES = ['average', 'mention', 'credits', 'decision'] as const;
export type PromotionResultValue = (typeof PROMOTION_RESULT_VALUES)[number];

export const PROMOTION_RESULT_LABELS: Record<PromotionResultValue, string> = {
  average: 'Moyenne',
  mention: 'Mention',
  credits: 'Crédits acquis',
  decision: 'Décision',
};

const text = (max: number) => z.string().trim().max(max);
const header = text(60).min(1, 'Indiquez l’en-tête.');
const column = <T extends readonly [string, ...string[]]>(values: T) =>
  z.object({ header, value: z.enum(values) });

const cursusSheet = z.object({
  enabled: z.boolean(),
  sheet: text(31).min(1, 'Indiquez le nom de l’onglet.'),
  title: text(200),
  identityLine: text(200),
  decision: text(200),
  columns: z.array(column(PROMOTION_PERSON_VALUES)).min(1).max(30),
});

/** Ordre des lignes des onglets de semestre. */
export const PROMOTION_ORDERS = ['matricule', 'name'] as const;
export const PROMOTION_ORDER_LABELS: Record<(typeof PROMOTION_ORDERS)[number], string> = {
  matricule: 'Numéro du matricule (chiffres de fin)',
  name: 'Nom et prénom',
};

/** Décisions annuelles nommées dans le classeur (motifs, mêmes variables que les titres). */
const yearDecisions = z.object({
  admitted: text(80),
  conditional: text(80),
  repeat: text(80),
  adjourned: text(80),
  retake: text(80),
  pending: text(80),
  /** Admis au dernier niveau de la formation. */
  finalAdmitted: text(80),
});

export const promotionExportFormatSchema = z.object({
  /** Note absente (EC non composé, examen d'UE manqué). */
  absentText: text(10),
  order: z.enum(PROMOTION_ORDERS),
  /** Mention sous le premier seuil des mentions (moyennes de semestre et d'année). */
  belowMention: text(40),
  yearDecisions,
  semesters: z.object({
    /** Motif du nom d'onglet : `{semester}` = numéro du semestre dans le cursus. */
    sheet: text(31).min(1, 'Indiquez le nom de l’onglet.'),
    title: text(200),
    identityLine: text(200),
    identity: z.array(column(PROMOTION_PERSON_VALUES)).min(1).max(15),
    /** En-têtes avec `{ue}` (code de l'UE). */
    unit: z.array(column(PROMOTION_UNIT_VALUES)).max(20),
    /** En-têtes avec `{semester}`. */
    semester: z.array(column(PROMOTION_RESULT_VALUES)).max(10),
    /** En-têtes avec `{year}` (année du cursus) ; sur le dernier semestre de chaque année. */
    year: z.array(column(PROMOTION_RESULT_VALUES)).max(10),
  }),
  attestation: cursusSheet,
  diploma: cursusSheet,
});
export type PromotionExportFormat = z.infer<typeof promotionExportFormatSchema>;

/**
 * Format proposé tant que l'établissement n'a rien réglé : la disposition du classeur de promotion d'IUP-Santé
 * (EF/ES par UE, sessions, résultats du semestre et de l'année, attestations puis diplômes), modifiable.
 */
export const DEFAULT_PROMOTION_EXPORT: PromotionExportFormat = {
  absentText: '-',
  order: 'matricule',
  belowMention: 'Insuffisant',
  yearDecisions: {
    admitted: "Admis(e) d'office",
    conditional: 'Passage conditionnel',
    repeat: 'Admis(e) à redoubler',
    adjourned: 'Ajourné(e)',
    retake: 'Rattrapage',
    pending: '',
    finalAdmitted: '{codeRoot}{year}{codeSuffix} validée',
  },
  semesters: {
    sheet: 'Relevés_notes S{semester}',
    title:
      'AA{years}Relevé de notes {codeRoot}{year}{semester}{codeSuffix} {lastName} {firstName} {matricule}',
    identityLine: '{firstName} {lastName}, {born} le {birthDate} à {birthPlace}',
    identity: [
      { header: 'N°', value: 'index' },
      { header: 'Titre fichier', value: 'title' },
      { header: 'Matricule', value: 'matricule' },
      { header: 'Prénom', value: 'firstName' },
      { header: 'Nom', value: 'lastName' },
      { header: 'Première ligne', value: 'identityLine' },
    ],
    unit: [
      { header: 'EF20{ue}', value: 'subjectMark' },
      { header: 'EF40{ue}', value: 'subjectWeighted' },
      { header: 'ES20{ue}', value: 'unitMark' },
      { header: 'ES60{ue}', value: 'unitWeighted' },
      { header: 'PS20{ue}', value: 'firstSession' },
      { header: 'DS20{ue}', value: 'retake' },
      { header: 'UE{ue}M', value: 'mark' },
      { header: 'UE{ue}C', value: 'credits' },
      { header: 'UE{ue}D', value: 'decision' },
    ],
    semester: [
      { header: 'MS{semester}', value: 'average' },
      { header: 'Me{semester}', value: 'mention' },
      { header: 'Cr{semester}', value: 'credits' },
      { header: 'De{semester}', value: 'decision' },
    ],
    year: [
      { header: 'ML{year}', value: 'average' },
      { header: 'MeL{year}', value: 'mention' },
      { header: 'CrL{year}', value: 'credits' },
      { header: 'DeL{year}', value: 'decision' },
    ],
  },
  attestation: {
    enabled: true,
    sheet: 'Attestation_réussite',
    title: 'P{promotion}Attestation de réussite {number} {lastName} {firstName} {matricule}',
    identityLine: '{civility} {firstName} {lastName}, {born} le {birthDate} à {birthPlace}',
    decision: '{concerned} a été {declared} {admitted}',
    columns: [
      { header: 'N°', value: 'index' },
      { header: 'Titre fichier', value: 'title' },
      { header: 'Prénom', value: 'firstName' },
      { header: 'Nom', value: 'lastName' },
      { header: 'N°Attestation', value: 'number' },
      { header: 'Première ligne', value: 'identityLine' },
      { header: 'Matricule', value: 'matricule' },
      { header: 'Décision_cursus', value: 'cursusDecision' },
      { header: 'Moy Cursus', value: 'cursusAverage' },
      { header: 'Mention Cursus', value: 'cursusMention' },
      { header: 'intéressé(e)', value: 'concerned' },
    ],
  },
  diploma: {
    enabled: true,
    sheet: 'Diplome',
    title: 'P{promotion}Diplome {number} {lastName} {firstName} {matricule}',
    identityLine: '{civility} {firstName} {lastName}, {born} le {birthDate} à {birthPlace}',
    decision: '{concerned} a été {declared} {admitted}',
    columns: [
      { header: 'N°', value: 'index' },
      { header: 'Titre fichier', value: 'title' },
      { header: 'Matricule', value: 'matricule' },
      { header: 'Prénom', value: 'firstName' },
      { header: 'Nom', value: 'lastName' },
      { header: 'Moy Cursus', value: 'cursusAverage' },
      { header: 'Mention Cursus', value: 'cursusMention' },
      { header: 'Première ligne', value: 'identityLine' },
      { header: 'N° Diplôme', value: 'number' },
    ],
  },
};

/** Variables des motifs de titre et de ligne d'identité, pour l'aide à l'écran. */
export const PROMOTION_EXPORT_VARIABLES: { name: string; label: string }[] = [
  { name: 'years', label: 'années de l’onglet, ex. 2223' },
  { name: 'promotion', label: 'années d’entrée de la promotion, ex. 2223' },
  { name: 'programCode', label: 'code de la formation, ex. LSIO-I' },
  { name: 'codeRoot', label: 'code avant le dernier tiret, ex. LSIO' },
  { name: 'codeSuffix', label: 'dernier tiret et suite, ex. -I' },
  { name: 'year', label: 'année du cursus, ex. 1' },
  { name: 'semester', label: 'semestre du cursus, ex. 2' },
  { name: 'lastName', label: 'nom' },
  { name: 'firstName', label: 'prénom' },
  { name: 'matricule', label: 'matricule' },
  { name: 'number', label: 'n° de l’attestation ou du diplôme' },
  { name: 'civility', label: 'Madame, Monsieur' },
  { name: 'born', label: 'née, né' },
  { name: 'birthDate', label: 'date de naissance' },
  { name: 'birthPlace', label: 'lieu de naissance' },
  { name: 'concerned', label: 'l’intéressée, l’intéressé' },
  { name: 'declared', label: 'déclarée, déclaré' },
  { name: 'admitted', label: 'admise, admis' },
];

/** Remplace `{nom}` par sa valeur ; une variable inconnue reste telle quelle. */
export function fillPattern(pattern: string, values: Record<string, string | number>): string {
  return pattern.replace(/\{(\w+)\}/g, (all, name: string) =>
    name in values ? String(values[name]) : all,
  );
}

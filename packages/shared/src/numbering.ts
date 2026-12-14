/**
 * Numérotation configurable par établissement (CLAUDE.md §6) : matricules, factures, reçus, documents.
 *
 * Jetons d'un format :
 *   {PREFIX}  préfixe de la séquence ;
 *   {YYYY}    année civile sur 4 chiffres, {YY} sur 2 chiffres (date de génération, fuseau de l'établissement) ;
 *   {AY}      nom court de l'année académique (« 2026-2027 ») ;
 *   {AYS}     année académique compacte : 2 chiffres du début et 2 de la fin (2022-2023 → « 2223 ») ;
 *   {PROG}    code de la formation (« LSIO-I », espaces retirés) : le compteur est alors propre à chaque formation ;
 *   {SEQ:n}   compteur complété à gauche par des zéros sur n chiffres (1 à 10). {SEQ} seul : sans zéros.
 * Tout autre texte est recopié tel quel. {SEQ…} est obligatoire, une seule fois.
 */

export const NUMBERING_TYPES = [
  'student_matricule',
  'application',
  'invoice',
  'receipt',
  'credit_note',
  'document',
  'vacation',
  'cash_voucher',
  'employee_number',
  'equipment_tag',
] as const;
export type NumberingType = (typeof NUMBERING_TYPES)[number];

export const NUMBERING_TYPE_LABELS: Record<NumberingType, string> = {
  student_matricule: 'Matricules des étudiants',
  application: 'Dossiers de candidature',
  invoice: 'Factures',
  receipt: 'Reçus de paiement',
  credit_note: 'Avoirs',
  document: 'Documents officiels',
  vacation: 'États de vacation des enseignants',
  cash_voucher: 'Pièces de caisse',
  employee_number: 'Numéros des employés',
  equipment_tag: 'Numéros d’inventaire du matériel',
};

/** Format proposé par défaut pour chaque usage. */
export const DEFAULT_NUMBERING: Record<
  NumberingType,
  { prefix: string; format: string; reset: NumberingResetPolicy }
> = {
  student_matricule: { prefix: 'ETU', format: '{PREFIX}{YY}{SEQ:5}', reset: 'academic_year' },
  application: { prefix: 'CAND', format: '{PREFIX}-{YYYY}-{SEQ:5}', reset: 'yearly' },
  invoice: { prefix: 'FAC', format: '{PREFIX}-{YYYY}-{SEQ:6}', reset: 'yearly' },
  receipt: { prefix: 'REC', format: '{PREFIX}-{YYYY}-{SEQ:6}', reset: 'yearly' },
  credit_note: { prefix: 'AV', format: '{PREFIX}-{YYYY}-{SEQ:5}', reset: 'yearly' },
  document: { prefix: 'DOC', format: '{PREFIX}-{YYYY}-{SEQ:6}', reset: 'yearly' },
  vacation: { prefix: 'VAC', format: '{PREFIX}-{YYYY}-{SEQ:5}', reset: 'yearly' },
  cash_voucher: { prefix: 'PC', format: '{PREFIX}-{YYYY}-{SEQ:6}', reset: 'yearly' },
  employee_number: { prefix: 'EMP', format: '{PREFIX}-{SEQ:4}', reset: 'never' },
  equipment_tag: { prefix: 'INV', format: '{PREFIX}-{SEQ:5}', reset: 'never' },
};

export type NumberingResetPolicy = 'never' | 'yearly' | 'academic_year';

const TOKEN = /\{([A-Z]+)(?::(\d+))?\}/g;
const KNOWN = new Set(['PREFIX', 'YYYY', 'YY', 'AY', 'AYS', 'PROG', 'SEQ']);

/** Erreurs d'un format, en français ; tableau vide si le format est valide. */
export function numberingFormatErrors(format: string): string[] {
  const errors: string[] = [];
  let seqCount = 0;
  for (const match of format.matchAll(TOKEN)) {
    const [, name, width] = match;
    if (!name || !KNOWN.has(name)) {
      errors.push(`Jeton inconnu : ${match[0]}.`);
      continue;
    }
    if (name === 'SEQ') {
      seqCount += 1;
      if (width !== undefined && (Number(width) < 1 || Number(width) > 10)) {
        errors.push('Le compteur {SEQ:n} accepte de 1 à 10 chiffres.');
      }
    } else if (width !== undefined) {
      errors.push(`Le jeton {${name}} ne prend pas de longueur.`);
    }
  }
  const leftover = format.replace(TOKEN, '');
  if (/[{}]/.test(leftover)) errors.push('Accolade isolée dans le format.');
  if (seqCount === 0) errors.push('Le format doit contenir le compteur {SEQ} ou {SEQ:n}.');
  if (seqCount > 1) errors.push('Le compteur {SEQ} ne peut apparaître qu’une fois.');
  return errors;
}

export interface NumberingValues {
  prefix: string;
  seq: number;
  /** Année civile de la génération (déjà calculée dans le fuseau de l'établissement). */
  year: number;
  /** Nom de l'année académique, si le format contient {AY}. */
  academicYear?: string | null;
  /** Années de début et de fin de l'année académique, si le format contient {AYS}. */
  academicYearSpan?: { start: number; end: number } | null;
  /** Code de la formation, si le format contient {PROG}. */
  programCode?: string | null;
}

/** Le format dépend-il de la formation (compteur par formation) ? */
export function numberingUsesProgram(format: string): boolean {
  return format.includes('{PROG}');
}

/** Code de formation tel qu'il apparaît dans un numéro : espaces retirés (« LSIO - I » → « LSIO-I »). */
export function compactProgramCode(code: string): string {
  return code.replace(/\s+/g, '');
}

/** Applique un format valide. */
export function formatNumber(format: string, values: NumberingValues): string {
  return format.replace(TOKEN, (_token, name: string, width?: string) => {
    switch (name) {
      case 'PREFIX':
        return values.prefix;
      case 'YYYY':
        return String(values.year).padStart(4, '0');
      case 'YY':
        return String(values.year % 100).padStart(2, '0');
      case 'AY':
        return values.academicYear ?? '';
      case 'AYS': {
        const span = values.academicYearSpan;
        if (!span) return '';
        const two = (n: number) => String(n % 100).padStart(2, '0');
        return `${two(span.start)}${two(span.end)}`;
      }
      case 'PROG':
        return values.programCode ? compactProgramCode(values.programCode) : '';
      case 'SEQ':
        return width ? String(values.seq).padStart(Number(width), '0') : String(values.seq);
      default:
        return _token;
    }
  });
}

/**
 * Clé de période du compteur : il repart à 1 à chaque nouvelle clé.
 * `academic_year` sans année académique connue : on retombe sur l'année civile.
 */
export function numberingPeriodKey(
  reset: NumberingResetPolicy,
  year: number,
  academicYearId?: string | null,
  programId?: string | null,
): string {
  const period =
    reset === 'never'
      ? 'all'
      : reset === 'academic_year' && academicYearId
        ? `ay:${academicYearId}`
        : `y:${year}`;
  // Format avec {PROG} : un compteur par formation (LSIO-I 001, LBM 001…).
  return programId ? `${period}:p:${programId}` : period;
}

/** Année civile d'un instant dans un fuseau donné. */
export function yearInTimeZone(date: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric' }).format(date));
}

/**
 * Intitulés des maquettes d'une formation (D-102) : liste des codes à nommer et application d'un fichier
 * « code → intitulé ». Fonctions pures, sans accès à la base : le service les appelle avec les maquettes lues.
 *
 * Seuls les intitulés changent : codes, crédits, coefficients, notes et calculs restent tels quels.
 */

export type LabelKind = 'unit' | 'subject';

/** UE ou matière d'une maquette, avec sa place dans le cursus (pour l'export et l'aperçu). */
export interface LabelTarget {
  kind: LabelKind;
  /** UE : `teaching_units.id` ; matière : `curriculum_subjects.id` (ligne de maquette). */
  id: string;
  code: string;
  name: string;
  levelRank: number;
  levelName: string;
  periodIndex: number;
  /** Code de l'UE parente (matières) ; code de l'UE elle-même (UE). */
  unitCode: string;
  sortOrder: number;
  /** Maquette (année) de l'UE ou de la matière : un code d'UE est unique par maquette. */
  curriculumId?: string;
  /** UE : code proposé (voir `suggestUnitCode`), repris dans la colonne « Nouveau code » du fichier. */
  suggestedCode?: string | null;
  /** Matière : fiche du catalogue, renommée aussi si elle ne porte encore que son code. */
  catalogue?: { id: string; code: string; name: string };
}

export interface LabelChange {
  target: LabelTarget;
  before: string;
  after: string;
  /** UE : nouveau code (colonne « Nouveau code »), sinon absent. */
  code?: { before: string; after: string };
}

/** Ligne du fichier : intitulé et, pour une UE, nouveau code (vides = inchangés). */
export interface LabelEntry {
  name: string | null;
  code: string | null;
}

const CODE_FORMAT = /^[A-Za-z0-9_.-]{1,20}$/;

export interface LabelPlan {
  changes: LabelChange[];
  /** Fiches du catalogue renommées (celles dont l'intitulé est encore leur code). */
  catalogue: { id: string; before: string; after: string }[];
  unchanged: number;
  /** Codes du fichier qui ne correspondent à aucune UE ni matière de la formation. */
  unknownCodes: string[];
}

const key = (code: string) => code.trim().toUpperCase();

/**
 * Intitulé provisoire posé par l'import d'une promotion : « UE SIO111 » pour une UE, le code seul pour une matière.
 * L'export le laisse vide, pour que l'établissement voie ce qu'il reste à nommer.
 */
export function isPlaceholder(target: Pick<LabelTarget, 'kind' | 'code' | 'name'>): boolean {
  const name = key(target.name);
  return name === key(target.code) || (target.kind === 'unit' && name === `UE ${key(target.code)}`);
}

const normalizeHeader = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Lit les lignes d'un onglet : la ligne d'en-tête (dans les 10 premières) contient une colonne « Code » et une
 * colonne « Intitulé », et éventuellement « Nouveau code ». Les lignes sans code ou sans rien à changer sont
 * ignorées ; pour un code répété, la dernière ligne l'emporte. Renvoie `null` sans en-tête reconnu.
 */
export function readLabelRows(rows: string[][]): Map<string, LabelEntry> | null {
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const headers = rows[r]!.map(normalizeHeader);
    const codeCol = headers.findIndex((h) => h === 'code');
    const nameCol = headers.findIndex((h) => h.startsWith('intitule'));
    const newCodeCol = headers.findIndex((h) => h === 'nouveau code');
    if (codeCol < 0 || nameCol < 0) continue;
    const labels = new Map<string, LabelEntry>();
    for (const row of rows.slice(r + 1)) {
      const code = (row[codeCol] ?? '').trim();
      const name = (row[nameCol] ?? '').replace(/\s+/g, ' ').trim();
      const newCode = newCodeCol >= 0 ? (row[newCodeCol] ?? '').trim() : '';
      if (!code || (!name && !newCode)) continue;
      labels.set(key(code), { name: name ? name.slice(0, 200) : null, code: newCode || null });
    }
    return labels;
  }
  return null;
}

/**
 * Code d'UE proposé à partir des codes de ses matières (préfixe commun) quand l'UE n'a qu'un numéro : l'import
 * d'une promotion lit « 111 » dans l'en-tête « UE111M », les matières s'appellent SIO1111, SIO1112… → « SIO111 ».
 * `null` si rien de sûr ne se déduit.
 */
export function suggestUnitCode(code: string, subjectCodes: readonly string[]): string | null {
  if (subjectCodes.length === 0) return null;
  let prefix = subjectCodes[0]!;
  for (const s of subjectCodes) while (!s.startsWith(prefix)) prefix = prefix.slice(0, -1);
  if (subjectCodes.length === 1) prefix = prefix.slice(0, -1);
  if (prefix === code || !prefix.endsWith(code) || !CODE_FORMAT.test(prefix)) return null;
  return prefix;
}

/** Changements à appliquer : chaque UE et matière dont le code figure dans le fichier avec autre chose. */
export function planLabels(
  targets: readonly LabelTarget[],
  labels: Map<string, LabelEntry>,
): LabelPlan & { invalidCodes: string[] } {
  const known = new Set(targets.map((t) => key(t.code)));
  const changes: LabelChange[] = [];
  const catalogue = new Map<string, { id: string; before: string; after: string }>();
  const invalidCodes = new Set<string>();
  let unchanged = 0;
  for (const target of targets) {
    const entry = labels.get(key(target.code));
    if (!entry) continue;
    const after = entry.name ?? target.name;
    let code: LabelChange['code'];
    if (target.kind === 'unit' && entry.code && entry.code !== target.code) {
      if (CODE_FORMAT.test(entry.code)) code = { before: target.code, after: entry.code };
      else invalidCodes.add(entry.code);
    }
    if (after === target.name && !code) {
      unchanged++;
    } else {
      changes.push({ target, before: target.name, after, ...(code ? { code } : {}) });
    }
    const fiche = target.catalogue;
    if (entry.name && fiche && key(fiche.name) === key(fiche.code) && fiche.name !== entry.name) {
      catalogue.set(fiche.id, { id: fiche.id, before: fiche.name, after: entry.name });
    }
  }
  return {
    changes,
    catalogue: [...catalogue.values()],
    unchanged,
    unknownCodes: [...labels.keys()].filter((c) => !known.has(c)).sort(),
    invalidCodes: [...invalidCodes].sort(),
  };
}

/**
 * Une ligne par code de la formation (le même code sur plusieurs années n'apparaît qu'une fois), dans l'ordre du
 * cursus : niveau, semestre, UE puis ses matières.
 */
export function labelSheetRows(targets: readonly LabelTarget[]): {
  kind: string;
  level: string;
  period: number;
  unitCode: string;
  code: string;
  newCode: string;
  name: string;
}[] {
  const sorted = [...targets].sort(
    (a, b) =>
      a.levelRank - b.levelRank ||
      a.periodIndex - b.periodIndex ||
      a.unitCode.localeCompare(b.unitCode) ||
      (a.kind === b.kind ? 0 : a.kind === 'unit' ? -1 : 1) ||
      a.sortOrder - b.sortOrder ||
      a.code.localeCompare(b.code),
  );
  const seen = new Map<string, { name: string; index: number }>();
  const rows: ReturnType<typeof labelSheetRows> = [];
  for (const t of sorted) {
    const name = isPlaceholder(t) ? '' : t.name;
    const previous = seen.get(key(t.code));
    if (previous) {
      // Même code sur une autre année : garder un vrai intitulé plutôt qu'un intitulé provisoire.
      if (!previous.name && name) {
        previous.name = name;
        rows[previous.index]!.name = name;
      }
      continue;
    }
    seen.set(key(t.code), { name, index: rows.length });
    rows.push({
      kind: t.kind === 'unit' ? 'UE' : 'Matière',
      level: t.levelName,
      period: t.periodIndex,
      unitCode: t.unitCode,
      code: t.code,
      newCode: (t.kind === 'unit' && t.suggestedCode) || '',
      name,
    });
  }
  return rows;
}

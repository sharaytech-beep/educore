import {
  PROGRAM_FORMAT_PRESETS,
  PROGRAM_IMPORT_COLUMNS,
  type ProgramFormat,
} from '@educore/validation';

/** Règles pures de la création simplifiée et de l'import des filières (D-110). */

export const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** « Licence », « licence pro », « 10 mois », « formation de 2 ans », « Master »… → type de formation. */
export function readFormat(value: string): ProgramFormat | null {
  const v = normalize(value);
  if (!v) return null;
  if (/^(licence|bachelor|lic\b|l3\b)/.test(v)) return 'licence';
  if (/^(master|mast\b|m2\b)/.test(v)) return 'master';
  if (/\b10 ?mois\b|\bunique\b|\b(1|un) ?an\b/.test(v)) return 'one_year';
  if (/\b(2|deux) ?ans\b/.test(v)) return 'two_years';
  return null;
}

interface DegreeLike {
  id: string;
  code: string;
  name: string;
  cycle: string | null;
  periodKind: string;
  periodsPerLevel: number;
  archivedAt: Date | null;
}

const KEYWORD: Record<ProgramFormat, RegExp> = {
  licence: /licence/,
  master: /master/,
  one_year: /10 mois/,
  two_years: /2 ans/,
};

/** Diplôme actif qui correspond déjà au type choisi (même découpage et même famille). */
export function matchDegree<T extends DegreeLike>(format: ProgramFormat, degrees: T[]): T | null {
  const { degree } = PROGRAM_FORMAT_PRESETS[format];
  return (
    degrees.find(
      (d) =>
        !d.archivedAt &&
        d.periodKind === degree.periodKind &&
        d.periodsPerLevel === degree.periodsPerLevel &&
        KEYWORD[format].test(normalize(`${d.name} ${d.cycle ?? ''}`)),
    ) ?? null
  );
}

/**
 * Passage des niveaux d'une filière à un autre type : un niveau garde son rang s'il existe dans le nouveau type (une
 * Licence 3 seule reste la 3e année), sinon il prend la première place libre ; le reste est retiré ou ajouté.
 */
export function planFormat<T extends { id: string; rank: number }>(
  format: ProgramFormat,
  levels: T[],
): {
  removed: T[];
  kept: Array<{ id: string; code: string; name: string; rank: number; moved: boolean }>;
  added: Array<{ code: string; name: string; rank: number }>;
} {
  const wanted = PROGRAM_FORMAT_PRESETS[format].levels.map((l, i) => ({ ...l, rank: i + 1 }));
  const sorted = [...levels].sort((a, b) => a.rank - b.rank);
  const others = sorted.filter((l) => !wanted.some((w) => w.rank === l.rank));
  const places = wanted.map((w) => ({
    wanted: w,
    level: sorted.find((l) => l.rank === w.rank) ?? others.shift(),
  }));
  return {
    removed: others,
    kept: places.flatMap(({ wanted: w, level }) =>
      level ? [{ id: level.id, ...w, moved: level.rank !== w.rank }] : [],
    ),
    added: places.flatMap(({ wanted: w, level }) => (level ? [] : [w])),
  };
}

/** Premier code libre : CODE, CODE-2, CODE-3… (sans tenir compte des majuscules). Le code retenu est réservé. */
export function freeCode(wanted: string, taken: Set<string>, max = 20): string {
  let code = wanted;
  for (let n = 2; taken.has(code.toLowerCase()); n++) {
    const suffix = `-${n}`;
    code = `${wanted.slice(0, max - suffix.length)}${suffix}`;
  }
  taken.add(code.toLowerCase());
  return code;
}

/** Classes d'un niveau : « LBM Licence 1 », ou « LBM Licence 1 — groupe A » s'il y en a plusieurs. */
export function classNames(
  programCode: string,
  level: { code: string; name: string },
  count: number,
): Array<{ code: string; name: string }> {
  return Array.from({ length: count }, (_, i) => {
    const group = String.fromCharCode(65 + i);
    return count === 1
      ? { code: `${programCode}-${level.code}`, name: `${programCode} ${level.name}` }
      : {
          code: `${programCode}-${level.code}-${group}`,
          name: `${programCode} ${level.name} — groupe ${group}`,
        };
  });
}

type ColumnKey = (typeof PROGRAM_IMPORT_COLUMNS)[number]['key'];
export type ProgramSheetRow = { line: number } & Record<ColumnKey, string>;

const HEADERS: Record<ColumnKey, RegExp> = {
  name: /^(nom|filiere|formation|intitule|libelle)/,
  code: /^code/,
  format: /^(type|duree|diplome|cycle)/,
  classes: /^(classes|nombre de classes)/,
  capacity: /^(places|capacite)/,
};

/** Lignes d'un onglet, colonnes reconnues par leur titre ; `null` si l'onglet n'est pas une liste de filières. */
export function readProgramRows(rows: string[][]): ProgramSheetRow[] | null {
  const at = rows.slice(0, 10).findIndex((r) => {
    const cells = r.map(normalize);
    return cells.some((c) => HEADERS.name.test(c)) && cells.some((c) => HEADERS.format.test(c));
  });
  if (at < 0) return null;
  const header = rows[at]!.map(normalize);
  const used = new Set<number>();
  const position = {} as Record<ColumnKey, number>;
  // Le type d'abord : « Type de formation » ne doit pas être pris pour le nom.
  for (const key of ['format', 'code', 'classes', 'capacity', 'name'] as const) {
    position[key] = header.findIndex((c, i) => !used.has(i) && HEADERS[key].test(c));
    used.add(position[key]);
  }
  const cell = (row: string[], key: ColumnKey) => (row[position[key]] ?? '').trim();
  return rows
    .slice(at + 1)
    .map((row, i) => ({
      line: at + i + 2,
      name: cell(row, 'name'),
      code: cell(row, 'code'),
      format: cell(row, 'format'),
      classes: cell(row, 'classes'),
      capacity: cell(row, 'capacity'),
    }))
    .filter((r) => r.name || r.code || r.format);
}

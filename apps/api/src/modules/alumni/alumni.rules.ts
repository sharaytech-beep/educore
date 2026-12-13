import {
  ALUMNI_INSERTED,
  ALUMNI_SITUATIONS,
  ALUMNI_STATS_MIN_RESPONSES,
  type AlumniSituationKey,
  type AlumniStatsDto,
  type AlumniStatsRowDto,
} from '@educore/validation';

/** Un diplômé, avec la situation déclarée s'il a consenti à son profil (sinon `null`). */
export interface StatsInput {
  programId: string | null;
  programName: string;
  graduationYear: number;
  situation: AlumniSituationKey | null;
}

function aggregate(
  key: Pick<AlumniStatsRowDto, 'programId' | 'programName' | 'graduationYear'>,
  rows: StatsInput[],
  min: number,
): AlumniStatsRowDto {
  const answered = rows.filter((r) => r.situation !== null);
  const masked = answered.length < min;
  const situations = Object.fromEntries(ALUMNI_SITUATIONS.map((s) => [s, 0])) as Record<
    AlumniSituationKey,
    number
  >;
  for (const r of answered) situations[r.situation!] += 1;
  const inserted = ALUMNI_INSERTED.reduce((sum, s) => sum + situations[s], 0);
  return {
    ...key,
    graduates: rows.length,
    respondents: answered.length,
    masked,
    situations: masked ? null : situations,
    insertionRate: masked ? null : Math.round((inserted / answered.length) * 100),
  };
}

/**
 * Statistiques d'insertion **agrégées** par formation et année de diplôme. Sous `min` réponses, la répartition et
 * le taux d'une ligne (et du total) sont masqués : on ne doit pas pouvoir reconnaître une personne.
 */
export function insertionStats(
  rows: StatsInput[],
  min: number = ALUMNI_STATS_MIN_RESPONSES,
): AlumniStatsDto {
  const groups = new Map<string, StatsInput[]>();
  for (const r of rows) {
    const key = `${r.programId ?? `nom:${r.programName.toLowerCase()}`}|${r.graduationYear}`;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }
  const lines = [...groups.values()]
    .map((list) =>
      aggregate(
        {
          programId: list[0]!.programId,
          programName: list[0]!.programName,
          graduationYear: list[0]!.graduationYear,
        },
        list,
        min,
      ),
    )
    .sort(
      (a, b) =>
        b.graduationYear - a.graduationYear || a.programName.localeCompare(b.programName, 'fr'),
    );
  return {
    minResponses: min,
    totals: aggregate({ programId: null, programName: 'Ensemble', graduationYear: 0 }, rows, min),
    rows: lines,
  };
}

/** Normalise un nom pour repérer un doublon d'import : minuscules, sans accents ni espaces multiples. */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

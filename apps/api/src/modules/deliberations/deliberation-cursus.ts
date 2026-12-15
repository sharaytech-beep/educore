/**
 * Moyenne de cursus (attestation de réussite, diplôme) : moyenne simple des moyennes de semestre du cursus, une par
 * niveau et par période. Règle d'IUP-Santé vérifiée sur ses données (docs/modules/24-import-promotions.md §3) ; c'est
 * aussi la règle LMD courante (les semestres ont tous 30 crédits).
 *
 * Quand un étudiant a plusieurs résultats pour le même semestre (redoublement, rattrapage), on retient celui de
 * l'année la plus récente, et dans une même année la session de rattrapage, qui remplace la session normale.
 */

export interface CursusPeriodResult {
  studentId: string;
  /** Moyenne après points de jury, sinon moyenne calculée. */
  average: number | null;
  levelId: string;
  periodIndex: number;
  /** Nom de l'année académique (« 2022-2023 ») : l'ordre alphabétique est l'ordre chronologique. */
  academicYearName: string;
  session: 'normal' | 'retake';
}

export interface CursusAverage {
  average: number | null;
  /** Semestres retenus (avec une moyenne). */
  periods: number;
}

export function cursusAverages(rows: readonly CursusPeriodResult[]): Map<string, CursusAverage> {
  const best = new Map<string, CursusPeriodResult>();
  const later = (a: CursusPeriodResult, b: CursusPeriodResult) =>
    a.academicYearName !== b.academicYearName
      ? a.academicYearName > b.academicYearName
      : a.session === 'retake' && b.session !== 'retake';
  for (const r of rows) {
    const key = `${r.studentId}|${r.levelId}|${r.periodIndex}`;
    const prev = best.get(key);
    if (!prev || later(r, prev)) best.set(key, r);
  }
  const sums = new Map<string, { total: number; count: number }>();
  for (const r of best.values()) {
    const s = sums.get(r.studentId) ?? { total: 0, count: 0 };
    if (r.average !== null) {
      s.total += r.average;
      s.count += 1;
    }
    sums.set(r.studentId, s);
  }
  return new Map(
    [...sums].map(([id, s]) => [
      id,
      { average: s.count > 0 ? s.total / s.count : null, periods: s.count },
    ]),
  );
}

/** « 2024-2025 » → « 2425 » (préfixe des numéros d'attestation et de diplôme). */
export function shortYears(name: string): string {
  const years = name.match(/\d{4}/g);
  return years && years.length >= 2 ? `${years[0]!.slice(2)}${years[1]!.slice(2)}` : '';
}

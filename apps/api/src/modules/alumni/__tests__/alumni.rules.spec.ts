import { describe, expect, it } from 'vitest';
import { insertionStats, normalizeName, type StatsInput } from '../alumni.rules';

const row = (situation: StatsInput['situation'], year = 2026, programId = 'p1'): StatsInput => ({
  programId,
  programName: 'Licence en soins infirmiers',
  graduationYear: year,
  situation,
});

describe('statistiques d’insertion', () => {
  it('masque une ligne sous 5 réponses, sans cacher le nombre de diplômés', () => {
    const stats = insertionStats([row('employed'), row('job_seeking'), row(null), row('employed')]);
    expect(stats.rows).toHaveLength(1);
    expect(stats.rows[0]).toMatchObject({
      graduates: 4,
      respondents: 3,
      masked: true,
      situations: null,
      insertionRate: null,
    });
    expect(stats.totals.masked).toBe(true);
  });

  it('donne la répartition et le taux d’insertion à partir de 5 réponses', () => {
    const stats = insertionStats([
      row('employed'),
      row('self_employed'),
      row('job_seeking'),
      row('further_studies'),
      row('employed'),
      row(null),
    ]);
    expect(stats.rows[0]).toMatchObject({
      graduates: 6,
      respondents: 5,
      masked: false,
      insertionRate: 60,
    });
    expect(stats.rows[0]!.situations).toMatchObject({
      employed: 2,
      self_employed: 1,
      job_seeking: 1,
      further_studies: 1,
      other: 0,
    });
  });

  it('groupe par formation et année, les plus récentes d’abord, et calcule le total sur l’ensemble', () => {
    const rows = [
      ...Array.from({ length: 3 }, () => row('employed', 2025)),
      ...Array.from({ length: 3 }, () => row('job_seeking', 2026)),
    ];
    const stats = insertionStats(rows);
    expect(stats.rows.map((r) => r.graduationYear)).toEqual([2026, 2025]);
    expect(stats.rows.every((r) => r.masked)).toBe(true);
    expect(stats.totals).toMatchObject({
      graduates: 6,
      respondents: 6,
      masked: false,
      insertionRate: 50,
    });
  });

  it('regroupe les formations importées hors catalogue par leur intitulé', () => {
    const stats = insertionStats([
      { programId: null, programName: 'BTS Santé', graduationYear: 2010, situation: null },
      { programId: null, programName: 'bts santé', graduationYear: 2010, situation: null },
    ]);
    expect(stats.rows).toHaveLength(1);
    expect(stats.rows[0]!.graduates).toBe(2);
  });
});

describe('normalisation des noms', () => {
  it('ignore la casse, les accents et les espaces', () => {
    expect(normalizeName('  NDÈYE  Fatou ')).toBe(normalizeName('ndeye fatou'));
  });
});

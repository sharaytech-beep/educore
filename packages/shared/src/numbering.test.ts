import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NUMBERING,
  NUMBERING_TYPES,
  formatNumber,
  numberingFormatErrors,
  numberingPeriodKey,
  numberingUsesProgram,
  yearInTimeZone,
} from './numbering';

describe('numérotation', () => {
  it('applique les jetons', () => {
    expect(formatNumber('{PREFIX}-{YYYY}-{SEQ:6}', { prefix: 'FAC', seq: 42, year: 2026 })).toBe(
      'FAC-2026-000042',
    );
    expect(formatNumber('{PREFIX}{YY}{SEQ:5}', { prefix: 'ETU', seq: 7, year: 2027 })).toBe(
      'ETU2700007',
    );
    expect(
      formatNumber('{AY}/{SEQ}', { prefix: '', seq: 123, year: 2026, academicYear: '2026-2027' }),
    ).toBe('2026-2027/123');
  });

  it('ne tronque jamais un compteur plus long que la largeur', () => {
    expect(formatNumber('{SEQ:2}', { prefix: '', seq: 1234, year: 2026 })).toBe('1234');
  });

  it('valide les formats', () => {
    expect(numberingFormatErrors('{PREFIX}-{YYYY}-{SEQ:6}')).toEqual([]);
    expect(numberingFormatErrors('{PREFIX}-{YYYY}')).toContain(
      'Le format doit contenir le compteur {SEQ} ou {SEQ:n}.',
    );
    expect(numberingFormatErrors('{SEQ}{SEQ:3}')).toHaveLength(1);
    expect(numberingFormatErrors('{FOO}{SEQ}')[0]).toMatch(/Jeton inconnu/);
    expect(numberingFormatErrors('{SEQ:0}')).toHaveLength(1);
    expect(numberingFormatErrors('{YYYY:2}{SEQ}')).toHaveLength(1);
    expect(numberingFormatErrors('{SEQ}}')).toContain('Accolade isolée dans le format.');
  });

  it('les formats par défaut sont valides', () => {
    for (const type of NUMBERING_TYPES) {
      expect(numberingFormatErrors(DEFAULT_NUMBERING[type].format)).toEqual([]);
    }
  });

  it('calcule la clé de période du compteur', () => {
    expect(numberingPeriodKey('never', 2026)).toBe('all');
    expect(numberingPeriodKey('yearly', 2026)).toBe('y:2026');
    expect(numberingPeriodKey('academic_year', 2026, 'abc')).toBe('ay:abc');
    expect(numberingPeriodKey('academic_year', 2026, null)).toBe('y:2026');
  });

  it("calcule l'année dans le fuseau de l'établissement", () => {
    // 31/12/2026 23:30 UTC = 31/12 à Dakar (UTC+0), mais déjà le 01/01/2027 à Nairobi (UTC+3).
    const instant = new Date('2026-12-31T23:30:00Z');
    expect(yearInTimeZone(instant, 'Africa/Dakar')).toBe(2026);
    expect(yearInTimeZone(instant, 'Africa/Nairobi')).toBe(2027);
  });

  it('matricule IUP-Santé : année académique compacte, code de formation, compteur sur 3 chiffres', () => {
    expect(
      formatNumber('{AYS}{PROG}{SEQ:3}', {
        prefix: '',
        seq: 1,
        year: 2022,
        academicYearSpan: { start: 2022, end: 2023 },
        programCode: 'LSIO - I',
      }),
    ).toBe('2223LSIO-I001');
    expect(numberingFormatErrors('{AYS}{PROG}{SEQ:3}')).toEqual([]);
    expect(numberingUsesProgram('{AYS}{PROG}{SEQ:3}')).toBe(true);
    expect(numberingUsesProgram('{PREFIX}{YY}{SEQ:5}')).toBe(false);
  });

  it('un compteur par formation quand le format contient {PROG}', () => {
    expect(numberingPeriodKey('academic_year', 2026, 'abc', 'prog1')).toBe('ay:abc:p:prog1');
    expect(numberingPeriodKey('never', 2026, null, 'prog1')).toBe('all:p:prog1');
  });
});

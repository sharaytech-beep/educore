import { describe, expect, it } from 'vitest';
import {
  academicPeriodSchema,
  academicYearSchema,
  campusSchema,
  isoDateSchema,
  numberingSequenceSchema,
  roomSchema,
  updateInstitutionSchema,
} from './institution';

describe('schémas du module établissement', () => {
  it('refuse une date impossible', () => {
    expect(isoDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(isoDateSchema.safeParse('2026-09-01').success).toBe(true);
    expect(isoDateSchema.safeParse('01/09/2026').success).toBe(false);
  });

  it("exige une fin d'année après le début", () => {
    expect(
      academicYearSchema.safeParse({
        name: '2026-2027',
        startDate: '2026-10-01',
        endDate: '2026-10-01',
      }).success,
    ).toBe(false);
    expect(
      academicYearSchema.safeParse({
        name: '2026-2027',
        startDate: '2026-10-01',
        endDate: '2027-07-31',
      }).success,
    ).toBe(true);
  });

  it("accepte une période d'un jour mais pas une période inversée", () => {
    const base = { name: 'Examens', type: 'exams' };
    expect(
      academicPeriodSchema.safeParse({ ...base, startDate: '2027-01-10', endDate: '2027-01-10' })
        .success,
    ).toBe(true);
    expect(
      academicPeriodSchema.safeParse({ ...base, startDate: '2027-01-10', endDate: '2027-01-09' })
        .success,
    ).toBe(false);
  });

  it('normalise les champs facultatifs', () => {
    const parsed = updateInstitutionSchema.parse({
      website: 'www.institut.sn',
      email: '',
      country: 'sn',
      city: '  ',
    });
    expect(parsed).toEqual({
      website: 'https://www.institut.sn',
      email: null,
      country: 'SN',
      city: null,
    });
  });

  it('valide les couleurs de la charte', () => {
    expect(updateInstitutionSchema.parse({ brandPrimaryColor: '#670CD7' })).toEqual({
      brandPrimaryColor: '#670cd7',
    });
    expect(updateInstitutionSchema.parse({ brandAccentColor: '' })).toEqual({
      brandAccentColor: null,
    });
    expect(updateInstitutionSchema.safeParse({ brandPrimaryColor: 'violet' }).success).toBe(false);
    expect(updateInstitutionSchema.safeParse({ brandPrimaryColor: 'red;}body{' }).success).toBe(
      false,
    );
  });

  it('refuse une mise à jour vide et un fuseau inconnu', () => {
    expect(updateInstitutionSchema.safeParse({}).success).toBe(false);
    expect(updateInstitutionSchema.safeParse({ timezone: 'Mars/Olympus' }).success).toBe(false);
    expect(updateInstitutionSchema.safeParse({ timezone: 'Africa/Abidjan' }).success).toBe(true);
  });

  it('valide codes, capacités et formats de numérotation', () => {
    expect(campusSchema.safeParse({ code: 'DKR 1', name: 'Dakar' }).success).toBe(false);
    expect(campusSchema.safeParse({ code: 'DKR', name: 'Dakar' }).success).toBe(true);
    expect(
      roomSchema.safeParse({
        campusId: '7f1f7d8e-2f0a-4c55-9a51-1f3a2b9a0c11',
        name: 'A1',
        type: 'classroom',
        capacity: 0,
      }).success,
    ).toBe(false);
    expect(
      numberingSequenceSchema.safeParse({
        prefix: 'FAC',
        format: '{PREFIX}-{YYYY}',
        reset: 'yearly',
      }).success,
    ).toBe(false);
    expect(
      numberingSequenceSchema.safeParse({
        prefix: 'FAC',
        format: '{PREFIX}-{SEQ:6}',
        reset: 'never',
      }).success,
    ).toBe(true);
  });
});

describe('libellés du journal', () => {
  it('traduit les actions connues et garde le code des autres', async () => {
    const { auditActionLabel } = await import('./audit-labels');
    expect(auditActionLabel('institution.campus.created')).toBe('Campus : création');
    expect(auditActionLabel('institution.module.disabled')).toBe('Module : désactivation');
    expect(auditActionLabel('x.y.z')).toBe('x.y.z');
  });
});

import { describe, expect, it } from 'vitest';
import { addDays, fromZoned, isoWeekday, toZoned } from './dates';

describe('fuseaux horaires', () => {
  it('Africa/Dakar : UTC+0 toute l’année', () => {
    expect(fromZoned('2027-01-11', '08:00', 'Africa/Dakar').toISOString()).toBe(
      '2027-01-11T08:00:00.000Z',
    );
    expect(fromZoned('2027-07-05', '14:30', 'Africa/Dakar').toISOString()).toBe(
      '2027-07-05T14:30:00.000Z',
    );
    expect(toZoned(new Date('2027-01-11T08:00:00Z'), 'Africa/Dakar')).toEqual({
      date: '2027-01-11',
      time: '08:00',
      weekday: 1,
    });
  });

  it('fuseau avec heure d’été (Europe/Paris) et décalage positif (Africa/Douala)', () => {
    expect(fromZoned('2027-01-11', '08:00', 'Europe/Paris').toISOString()).toBe(
      '2027-01-11T07:00:00.000Z',
    );
    expect(fromZoned('2027-07-05', '08:00', 'Europe/Paris').toISOString()).toBe(
      '2027-07-05T06:00:00.000Z',
    );
    expect(fromZoned('2027-03-01', '23:30', 'Africa/Douala').toISOString()).toBe(
      '2027-03-01T22:30:00.000Z',
    );
    expect(toZoned(new Date('2027-03-01T23:30:00Z'), 'Africa/Douala').date).toBe('2027-03-02');
  });

  it('jours de la semaine et décalage de dates', () => {
    expect(isoWeekday('2027-01-11')).toBe(1);
    expect(isoWeekday('2027-01-17')).toBe(7);
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  });
});

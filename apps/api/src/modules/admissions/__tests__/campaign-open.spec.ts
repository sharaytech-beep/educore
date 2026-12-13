import { describe, expect, it } from 'vitest';
import { isCampaignOpen } from '../campaigns.service';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('isCampaignOpen', () => {
  const base = { status: 'published' as const, opensOn: d('2026-09-01') };

  it('ouverte entre ses dates, fermée après la clôture', () => {
    const c = { ...base, closesOn: d('2026-12-31') };
    expect(isCampaignOpen(c, '2026-12-13')).toBe(true);
    expect(isCampaignOpen(c, '2027-01-01')).toBe(false);
  });

  it('admissions en continu : ouverte sans limite après son ouverture', () => {
    const c = { ...base, closesOn: null };
    expect(isCampaignOpen(c, '2026-08-31')).toBe(false);
    expect(isCampaignOpen(c, '2026-12-13')).toBe(true);
    expect(isCampaignOpen(c, '2030-06-01')).toBe(true);
  });

  it('jamais ouverte si elle n’est pas publiée', () => {
    expect(isCampaignOpen({ ...base, status: 'draft', closesOn: null }, '2026-12-13')).toBe(false);
  });
});

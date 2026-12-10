import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLES, isPermissionCode } from './catalog';

describe('isPermissionCode', () => {
  it('accepte le format <module>.<ressource>.<action>', () => {
    expect(isPermissionCode('finance.invoice.create')).toBe(true);
    expect(isPermissionCode('grades.grade.validate')).toBe(true);
    expect(isPermissionCode('institution.academic_year.close')).toBe(true);
  });

  it('refuse les formats invalides', () => {
    expect(isPermissionCode('finance.invoice')).toBe(false);
    expect(isPermissionCode('Finance.Invoice.Create')).toBe(false);
    expect(isPermissionCode('finance.invoice.create.extra')).toBe(false);
  });
});

describe('DEFAULT_ROLES', () => {
  it('contient les 8 rôles du PRD avec des codes uniques', () => {
    const codes = DEFAULT_ROLES.map((role) => role.code);
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
  });

  it('marque comme sensibles (MFA) le Super Admin, le Directeur général et le Comptable', () => {
    const sensitive = DEFAULT_ROLES.filter((role) => role.sensitive).map((role) => role.code);
    expect(sensitive).toEqual(['platform_admin', 'institution_admin', 'accountant']);
  });
});

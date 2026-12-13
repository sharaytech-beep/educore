import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  can,
  DEFAULT_ROLES,
  defaultPermissionsFor,
  EXCEPTIONAL_ACCESS_PERMISSIONS,
  INSTITUTION_DEFAULT_ROLES,
  isCatalogPermission,
  isPermissionCode,
  isPlatformPermission,
  PERMISSIONS,
} from './catalog';
import { expandCodes, parsePermissionMatrix } from './matrix';

const ROLE_BY_COLUMN: Record<string, string> = {
  SA: 'platform_admin',
  DG: 'institution_admin',
  DE: 'academic_director',
  SCO: 'registrar',
  CPT: 'accountant',
  ENS: 'teacher',
  ETU: 'student',
  PAR: 'guardian',
  RH: 'hr_manager',
};

describe('isPermissionCode', () => {
  it('accepte le format <module>.<ressource>.<action>', () => {
    expect(isPermissionCode('finance.invoice.create')).toBe(true);
    expect(isPermissionCode('institution.academic_year.close')).toBe(true);
  });

  it('refuse les formats invalides', () => {
    expect(isPermissionCode('finance.invoice')).toBe(false);
    expect(isPermissionCode('Finance.Invoice.Create')).toBe(false);
    expect(isPermissionCode('finance.invoice.create.extra')).toBe(false);
  });
});

describe('catalogue', () => {
  it('ne contient que des codes valides et uniques', () => {
    const codes = PERMISSIONS.map((p) => p.code);
    expect(codes.every(isPermissionCode)).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('est identique à la matrice de PERMISSIONS.md', () => {
    const markdown = readFileSync(resolve(process.cwd(), '../../PERMISSIONS.md'), 'utf8');
    const fromDoc = parsePermissionMatrix(markdown).map((row) => ({
      code: row.code,
      roles: Object.fromEntries(
        Object.entries(row.grants)
          .filter(([column]) => ROLE_BY_COLUMN[column])
          .map(([column, grant]) => [ROLE_BY_COLUMN[column], grant]),
      ),
    }));
    const fromCode = PERMISSIONS.map((p) => ({ code: p.code, roles: { ...p.roles } }));
    expect(fromCode).toEqual(fromDoc);
  });

  it('développe les codes abrégés du document', () => {
    expect(expandCodes('`users.user.update` / `.deactivate`')).toEqual([
      'users.user.update',
      'users.user.deactivate',
    ]);
    expect(expandCodes('`internships.company.manage` / `.internship.manage`')).toEqual([
      'internships.company.manage',
      'internships.internship.manage',
    ]);
  });

  it('reconnaît les permissions du catalogue', () => {
    expect(isCatalogPermission('audit.log.read')).toBe(true);
    expect(isCatalogPermission('audit.log.delete')).toBe(false);
  });
});

describe('rôles par défaut', () => {
  it('contient les 8 rôles du PRD et le Responsable RH (module 23), avec des codes uniques', () => {
    const codes = DEFAULT_ROLES.map((role) => role.code);
    expect(codes).toHaveLength(9);
    expect(new Set(codes).size).toBe(9);
  });

  it('marque comme sensibles (MFA) le Super Admin, les deux directeurs, le Comptable et le Responsable RH', () => {
    const sensitive = DEFAULT_ROLES.filter((role) => role.sensitive).map((role) => role.code);
    expect(sensitive).toEqual([
      'platform_admin',
      'institution_admin',
      'academic_director',
      'accountant',
      'hr_manager',
    ]);
  });

  it('ne copie pas le Super Admin dans les établissements', () => {
    expect(INSTITUTION_DEFAULT_ROLES.map((r) => r.code)).not.toContain('platform_admin');
  });

  it("ne donne au Super Admin que des permissions de plateforme, jamais l'accès aux données", () => {
    const codes = defaultPermissionsFor('platform_admin').map((p) => p.code);
    expect(codes.length).toBeGreaterThan(0);
    expect(codes.every((c) => c.startsWith('platform.'))).toBe(true);
    expect(isPlatformPermission('platform.institution.create')).toBe(true);
    expect(isPlatformPermission('platform.exceptional_access.review')).toBe(false);
  });

  it('donne au Directeur général le journal d’audit et pas à l’enseignant', () => {
    const dg = defaultPermissionsFor('institution_admin').map((p) => p.code);
    const ens = defaultPermissionsFor('teacher').map((p) => p.code);
    expect(dg).toContain('audit.log.read');
    expect(ens).not.toContain('audit.log.read');
  });
});

describe('can', () => {
  it('accorde si une attribution porte la permission, quelle que soit la portée', () => {
    const assignments = [
      { code: 'students.student.read', scopeType: 'campus' as const, scopeId: 'c1' },
    ];
    expect(can(assignments, 'students.student.read')).toBe(true);
    expect(can(assignments, 'students.student.create')).toBe(false);
  });
});

describe('accès exceptionnel', () => {
  it('ne donne que des permissions de lecture', () => {
    expect(EXCEPTIONAL_ACCESS_PERMISSIONS.length).toBeGreaterThan(0);
    expect(EXCEPTIONAL_ACCESS_PERMISSIONS.every((c) => c.endsWith('.read'))).toBe(true);
    expect(EXCEPTIONAL_ACCESS_PERMISSIONS).toContain('students.student.read');
  });
});

describe('libellés et modèles de rôles', () => {
  it('donne un libellé français à chaque permission et des modèles valides', async () => {
    const { permissionLabel, ROLE_TEMPLATES, untranslatedParts } = await import('./labels');
    const { PERMISSIONS, isCatalogPermission, PLATFORM_PERMISSIONS } = await import('./catalog');
    expect(permissionLabel('finance.invoice.create')).toBe('Créer : factures');
    for (const p of PERMISSIONS) expect(untranslatedParts(p.code), p.code).toEqual([]);
    for (const t of ROLE_TEMPLATES) {
      for (const code of t.permissions) {
        expect(isCatalogPermission(code), code).toBe(true);
        expect(PLATFORM_PERMISSIONS.has(code)).toBe(false);
      }
    }
  });
});

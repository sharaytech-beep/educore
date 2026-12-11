import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@educore/permissions';
import { activationBlockers, MODULE_CATALOG, moduleOfPermission, type ModuleCode } from './modules';

describe('registre des modules', () => {
  it('contient les 20 modules du PRD et l’extension santé, aux dépendances connues', () => {
    expect(MODULE_CATALOG).toHaveLength(21);
    const codes = new Set<string>(MODULE_CATALOG.map((m) => m.code));
    for (const m of MODULE_CATALOG)
      for (const dep of m.dependencies) expect(codes.has(dep)).toBe(true);
  });

  it('rattache chaque permission métier à son module ; les fonctions transverses restent hors registre', () => {
    expect(moduleOfPermission('finance.invoice.create')).toBe('finance');
    expect(moduleOfPermission('academics.structure.read')).toBe('academics');
    for (const code of [
      'users.user.read',
      'roles.role.manage',
      'audit.log.read',
      'institution.settings.read',
    ]) {
      expect(moduleOfPermission(code)).toBeNull();
    }
    const transverse = new Set(['platform', 'institution', 'users', 'roles', 'audit', 'dashboard']);
    for (const p of PERMISSIONS) {
      const prefix = p.code.split('.')[0]!;
      if (!transverse.has(prefix)) expect(moduleOfPermission(p.code), p.code).not.toBeNull();
    }
  });

  it('bloque une activation sans ses dépendances et une désactivation dont un module dépend', () => {
    const enabled = new Set<ModuleCode>(['academics', 'students', 'finance']);
    const isEnabled = (c: ModuleCode) => enabled.has(c);
    expect(activationBlockers('schedules', true, isEnabled)).toEqual(['teachers']);
    expect(activationBlockers('students', false, isEnabled)).toEqual(['finance']);
    expect(activationBlockers('library', false, isEnabled)).toEqual([]);
  });
});

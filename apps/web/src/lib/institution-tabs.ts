import type { PermissionCode } from '@educore/permissions';

/** Onglets de la section Établissement (utilisables côté serveur et côté navigateur). */
export const INSTITUTION_TABS: Array<{ href: string; label: string; any: PermissionCode[] }> = [
  {
    href: '/etablissement/parametres',
    label: 'Paramètres',
    any: ['institution.settings.read', 'institution.settings.update'],
  },
  {
    href: '/etablissement/campus',
    label: 'Campus et départements',
    any: [
      'institution.settings.read',
      'institution.campus.manage',
      'institution.department.manage',
    ],
  },
  {
    href: '/etablissement/salles',
    label: 'Bâtiments et salles',
    any: ['institution.settings.read', 'institution.room.manage'],
  },
  {
    href: '/etablissement/annees',
    label: 'Années académiques',
    any: ['institution.settings.read', 'institution.academic_year.manage'],
  },
  {
    href: '/etablissement/signataires',
    label: 'Signataires',
    any: ['institution.signatory.manage'],
  },
  {
    href: '/etablissement/numerotation',
    label: 'Numérotation',
    any: ['institution.numbering.manage'],
  },
  {
    href: '/etablissement/portails',
    label: 'Portails',
    any: ['institution.settings.read', 'institution.settings.update'],
  },
  {
    href: '/etablissement/modules',
    label: 'Modules',
    any: ['institution.settings.read', 'institution.module.toggle'],
  },
  {
    href: '/etablissement/acces-exceptionnels',
    label: 'Accès exceptionnels',
    any: ['platform.exceptional_access.review'],
  },
];

/** Onglets visibles selon les permissions (affichage seulement : l'API vérifie chaque accès). */
export function visibleTabs(permissions: readonly string[]) {
  const set = new Set(permissions);
  return INSTITUTION_TABS.filter((tab) => tab.any.some((p) => set.has(p)));
}

import type { PermissionCode } from '@educore/permissions';
import { visibleTabs } from './institution-tabs';

export type NavIcon = 'dashboard' | 'institution' | 'audit' | 'account';

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  /** Visible si l'utilisateur a au moins une de ces permissions (absent : visible par tout membre). */
  any?: PermissionCode[];
  /** Règle particulière (ex. au moins un onglet visible). */
  visible?: (permissions: readonly string[]) => boolean;
}

/**
 * Registre du menu (PRD §9.2). Chaque module ajoute ses entrées ici quand ses écrans existent :
 * aucune entrée ne mène à un écran vide ou factice (CLAUDE.md §5.3).
 * Le filtrage selon les modules activés de l'établissement arrivera avec le registre des modules (module 05).
 */
export const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Pilotage',
    items: [{ label: 'Tableau de bord', href: '/', icon: 'dashboard' }],
  },
  {
    label: 'Administration',
    items: [
      {
        label: 'Établissement',
        href: '/etablissement',
        icon: 'institution',
        visible: (p) => visibleTabs(p).length > 0,
      },
      { label: 'Journal d’audit', href: '/journal-audit', icon: 'audit', any: ['audit.log.read'] },
    ],
  },
  {
    label: 'Mon espace',
    items: [{ label: 'Mon compte', href: '/mon-compte', icon: 'account' }],
  },
];

export function visibleNav(permissions: readonly string[]) {
  const set = new Set(permissions);
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      item.visible ? item.visible(permissions) : !item.any || item.any.some((p) => set.has(p)),
    ),
  })).filter((group) => group.items.length > 0);
}

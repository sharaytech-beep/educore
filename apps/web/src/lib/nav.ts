import type { PermissionCode } from '@educore/permissions';
import type { ModuleCode } from '@educore/shared';
import { visibleTabs } from './institution-tabs';

export type NavIcon =
  | 'dashboard'
  | 'institution'
  | 'users'
  | 'roles'
  | 'audit'
  | 'account'
  | 'academics'
  | 'admissions'
  | 'students'
  | 'documents'
  | 'teachers'
  | 'schedules'
  | 'attendance'
  | 'grades'
  | 'deliberations'
  | 'transcripts'
  | 'finance'
  | 'communication'
  | 'reports'
  | 'library'
  | 'internships'
  | 'clinical'
  | 'hr'
  | 'leave'
  | 'facilities'
  | 'alumni'
  | 'incident'
  | 'help'
  | 'platform';

export interface NavItem {
  label: string;
  href: string;
  icon: NavIcon;
  /** Visible si l'utilisateur a au moins une de ces permissions (absent : visible par tout membre). */
  any?: PermissionCode[];
  /** Module métier de l'entrée : masquée si l'établissement l'a désactivé (absent : fonction transverse). */
  module?: ModuleCode;
  /** Règle particulière (ex. au moins un onglet visible). */
  visible?: (permissions: readonly string[]) => boolean;
}

/**
 * Registre du menu (PRD §9.2). Chaque module ajoute ses entrées ici quand ses écrans existent :
 * aucune entrée ne mène à un écran vide ou factice (CLAUDE.md §5.3).
 * Une entrée liée à un module disparaît quand l'établissement le désactive (registre des modules, module 05).
 */
export const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    // Module 19 : console du Super Admin (permissions de plateforme, hors établissement).
    label: 'Plateforme',
    items: [
      {
        label: 'Console plateforme',
        href: '/admin-plateforme',
        icon: 'platform',
        any: ['platform.stats.read'],
      },
    ],
  },
  {
    label: 'Pilotage',
    items: [
      {
        label: 'Tableau de bord',
        href: '/',
        icon: 'dashboard',
        // Super Admin hors établissement : « / » le renvoie à la console, déjà dans le menu.
        visible: (permissions) =>
          permissions.length === 0 || permissions.some((p) => !p.startsWith('platform.')),
      },
      {
        label: 'Rapports',
        href: '/rapports',
        icon: 'reports',
        module: 'reporting',
        any: ['reporting.admin.read', 'reporting.academic.read', 'reporting.finance.read'],
      },
    ],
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
      {
        label: 'Utilisateurs',
        href: '/utilisateurs',
        icon: 'users',
        any: ['users.user.read', 'users.user.invite'],
      },
      {
        label: 'Rôles et permissions',
        href: '/utilisateurs/roles',
        icon: 'roles',
        any: ['roles.role.read'],
      },
      { label: 'Journal d’audit', href: '/journal-audit', icon: 'audit', any: ['audit.log.read'] },
    ],
  },
  {
    label: 'Scolarité',
    items: [
      {
        label: 'Admissions',
        href: '/admissions',
        icon: 'admissions',
        any: ['admissions.application.read', 'admissions.campaign.read'],
        module: 'admissions',
      },
      {
        label: 'Relevés et diplômes',
        href: '/releves',
        icon: 'transcripts',
        any: ['deliberations.deliberation.read'],
        module: 'deliberations',
      },
      {
        label: 'Étudiants',
        href: '/etudiants',
        icon: 'students',
        any: ['students.student.read'],
        module: 'students',
      },
      {
        label: 'Documents',
        href: '/documents',
        icon: 'documents',
        any: [
          'documents.document.read',
          'documents.request.approve',
          'documents.card.generate',
          'documents.template.manage',
        ],
        module: 'documents',
      },
    ],
  },
  {
    label: 'Pédagogie',
    items: [
      {
        label: 'Structure académique',
        href: '/academique',
        icon: 'academics',
        any: ['academics.structure.read'],
        module: 'academics',
      },
      {
        label: 'Enseignants',
        href: '/enseignants',
        icon: 'teachers',
        any: ['teachers.teacher.read', 'teachers.payroll.read'],
        module: 'teachers',
      },
      {
        label: 'Emplois du temps',
        href: '/emplois-du-temps',
        icon: 'schedules',
        any: ['schedules.schedule.read'],
        module: 'schedules',
      },
      {
        label: 'Présences',
        href: '/presences',
        icon: 'attendance',
        any: ['attendance.record.read'],
        module: 'attendance',
      },
      {
        label: 'Notes',
        href: '/notes',
        icon: 'grades',
        any: ['grades.grade.read'],
        module: 'grades',
      },
      {
        label: 'Délibérations',
        href: '/deliberations',
        icon: 'deliberations',
        any: ['deliberations.deliberation.read'],
        module: 'deliberations',
      },
      {
        label: 'Stages',
        href: '/stages',
        icon: 'internships',
        any: ['internships.internship.read', 'internships.internship.manage'],
        module: 'internships',
      },
      {
        label: 'Rotations hospitalières',
        href: '/sante/rotations',
        icon: 'clinical',
        any: ['health.rotation.manage'],
        module: 'health',
      },
      {
        label: 'Référentiels de compétences',
        href: '/sante/referentiels',
        icon: 'clinical',
        any: ['health.rotation.manage'],
        module: 'health',
      },
      {
        label: 'Bibliothèque numérique',
        href: '/bibliotheque',
        icon: 'library',
        any: ['library.resource.read', 'library.catalog.manage'],
        module: 'library',
      },
    ],
  },
  {
    label: 'Finances',
    items: [
      {
        label: 'Facturation et paiements',
        href: '/finances',
        icon: 'finance',
        any: ['finance.invoice.read'],
        module: 'finance',
      },
    ],
  },
  {
    label: 'Ressources humaines',
    items: [
      {
        label: 'Personnel',
        href: '/rh',
        icon: 'hr',
        any: ['hr.employee.read'],
        module: 'hr',
      },
      {
        label: 'Congés du personnel',
        href: '/rh/conges',
        icon: 'leave',
        any: ['hr.leave.approve'],
        module: 'hr_leave',
      },
      {
        label: 'Rémunérations',
        href: '/rh/remunerations',
        icon: 'finance',
        any: ['hr.payroll.manage'],
        module: 'hr',
      },
    ],
  },
  {
    label: 'Infrastructures',
    items: [
      {
        label: 'Infrastructures',
        href: '/infrastructures',
        icon: 'facilities',
        any: ['facilities.equipment.manage'],
        module: 'facilities',
      },
    ],
  },
  {
    label: 'Anciens étudiants',
    items: [
      {
        label: 'Anciens étudiants',
        href: '/anciens',
        icon: 'alumni',
        any: ['alumni.offer.manage'],
        module: 'alumni',
      },
    ],
  },
  {
    label: 'Communication',
    items: [
      // Annonces reçues : tout membre ; messagerie, modèles et journal selon les permissions (onglets).
      {
        label: 'Communication',
        href: '/communication',
        icon: 'communication',
        module: 'communication',
      },
    ],
  },
  {
    // Portails (module 17) pour un membre du personnel qui est aussi enseignant ou étudiant.
    label: 'Mes espaces',
    items: [
      {
        label: 'Espace enseignant',
        href: '/enseignant',
        icon: 'teachers',
        any: ['grades.grade.enter'],
      },
      {
        label: 'Espace étudiant',
        href: '/etudiant',
        icon: 'students',
        any: ['students.student.update_self'],
      },
    ],
  },
  {
    label: 'Mon espace',
    items: [
      {
        label: 'Mes congés',
        href: '/mes-conges',
        icon: 'leave',
        any: ['hr.leave.request'],
        module: 'hr_leave',
      },
      {
        label: 'Signaler un incident',
        href: '/incidents',
        icon: 'incident',
        any: ['facilities.incident.report'],
        module: 'facilities',
      },
      { label: 'Mon compte', href: '/mon-compte', icon: 'account' },
      { label: 'Aide', href: '/aide', icon: 'help' },
    ],
  },
];

export function visibleNav(
  permissions: readonly string[],
  disabledModules: readonly string[] = [],
) {
  const set = new Set(permissions);
  const disabled = new Set(disabledModules);
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        !(item.module && disabled.has(item.module)) &&
        (item.visible ? item.visible(permissions) : !item.any || item.any.some((p) => set.has(p))),
    ),
  })).filter((group) => group.items.length > 0);
}

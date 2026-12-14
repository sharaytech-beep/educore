/**
 * Libellés français des permissions, pour la matrice des rôles (module 03).
 * « Action : ressource », par exemple `finance.invoice.create` → « Créer : factures ».
 * La description du catalogue, quand elle existe, est ajoutée entre parenthèses.
 */
import { PERMISSIONS } from './permissions.generated';
import type { PermissionCode } from './catalog';

const RESOURCES: Record<string, string> = {
  academic: 'résultats académiques',
  academic_year: 'années académiques',
  admin: 'statistiques administratives',
  announcement: 'annonces',
  application: 'candidatures',
  assessment: 'évaluations',
  assignment: 'affectations',
  availability: 'disponibilités',
  campaign: 'campagnes d’admission',
  campus: 'campus',
  card: 'cartes',
  cash: 'caisse',
  catalog: 'catalogue',
  company: 'entreprises',
  conflict: 'conflits d’emploi du temps',
  contract: 'contrats',
  correction: 'corrections de notes',
  curriculum: 'maquettes pédagogiques',
  debt: 'impayés',
  decision: 'décisions',
  deliberation: 'délibérations',
  history: 'promotions passées',
  delivery_log: 'journal d’envoi',
  department: 'départements',
  director: 'tableau de bord directeur',
  directory: 'annuaire',
  discount: 'remises',
  document: 'documents',
  employee: 'personnel',
  enrollment: 'inscriptions',
  equipment: 'équipements',
  evaluation: 'évaluations de stage',
  exam_session: 'sessions d’examen',
  exceptional_access: 'accès exceptionnels',
  export: 'exports',
  facility: 'lieux de stage',
  fee: 'frais de dossier',
  fee_structure: 'grilles de frais',
  finance: 'statistiques financières',
  graduate: 'diplômés (anciens étudiants)',
  grade: 'notes',
  grading_rule: 'règles de calcul',
  guardian: 'parents et tuteurs',
  hours: 'heures effectuées',
  import: 'imports',
  incident: 'incidents',
  institution: 'établissements',
  internship: 'stages',
  invoice: 'factures',
  justification: 'justificatifs d’absence',
  leave: 'congés',
  loan: 'prêts',
  log: 'journal d’audit',
  material: 'supports de cours',
  logbook: 'carnets de stage',
  message: 'messages',
  module: 'modules',
  numbering: 'numérotation',
  payment: 'paiements',
  payroll: 'rémunérations',
  plan: 'offres',
  offer: 'offres d’emploi et de stage',
  profile: 'profil',
  record: 'présences',
  refund: 'remboursements',
  reminder: 'relances',
  report: 'rapports financiers',
  request: 'demandes',
  resource: 'ressources',
  results: 'résultats',
  role: 'rôles',
  room: 'salles',
  rotation: 'rotations cliniques',
  schedule: 'emplois du temps',
  security_log: 'journal de sécurité',
  session: 'sessions',
  settings: 'paramètres',
  signatory: 'signataires',
  site: 'bandeau du site public',
  stats: 'statistiques',
  status: 'statuts',
  structure: 'structure académique',
  student: 'étudiants',
  subscription: 'abonnements',
  teacher: 'enseignants',
  template: 'modèles',
  threshold: 'seuils d’alerte',
  user: 'utilisateurs',
};

const ACTIONS: Record<string, string> = {
  approve: 'Approuver',
  cancel: 'Annuler',
  change: 'Changer',
  close: 'Clôturer',
  import: 'Importer',
  complete: 'Marquer comme effectué',
  confirm: 'Confirmer',
  convert: 'Convertir',
  correct: 'Corriger',
  create: 'Créer',
  deactivate: 'Désactiver',
  declare: 'Déclarer',
  enter: 'Saisir',
  export: 'Exporter',
  generate: 'Générer',
  invite: 'Inviter',
  manage: 'Gérer',
  operate: 'Tenir',
  override: 'Forcer',
  pay_online: 'Payer en ligne',
  publish: 'Publier',
  read: 'Consulter',
  reopen: 'Rouvrir',
  report: 'Signaler',
  request: 'Demander',
  review: 'Examiner',
  revoke: 'Révoquer',
  run: 'Lancer',
  send: 'Envoyer',
  submit: 'Soumettre',
  supervise: 'Superviser',
  suspend: 'Suspendre',
  take: 'Faire l’appel',
  toggle: 'Activer ou désactiver',
  update: 'Modifier',
  update_self: 'Modifier ses propres',
  update_status: 'Changer le statut des',
  validate: 'Valider',
};

const DESCRIPTIONS = new Map<string, string>(
  PERMISSIONS.flatMap((p) =>
    'description' in p && p.description ? [[p.code, p.description]] : [],
  ),
);

/** Parties d'un code sans traduction (vide si tout est traduit) : vérifié par les tests. */
export function untranslatedParts(code: string): string[] {
  const [, resource = '', action = ''] = code.split('.');
  return [...(RESOURCES[resource] ? [] : [resource]), ...(ACTIONS[action] ? [] : [action])];
}

export function permissionLabel(code: PermissionCode | string): string {
  const [, resource = '', action = ''] = code.split('.');
  const base = `${ACTIONS[action] ?? action} : ${RESOURCES[resource] ?? resource}`;
  const description = DESCRIPTIONS.get(code);
  return description ? `${base} (${description})` : base;
}

/**
 * Modèles de rôles personnalisés (PERMISSIONS.md §2) : un point de départ, modifiable avant la création.
 */
export const ROLE_TEMPLATES: ReadonlyArray<{
  key: string;
  name: string;
  description: string;
  permissions: readonly PermissionCode[];
}> = [
  {
    key: 'secretary',
    name: 'Secrétaire',
    description: 'Lecture des étudiants, demandes de documents.',
    permissions: ['students.student.read', 'documents.request.create', 'documents.document.read'],
  },
  {
    key: 'admissions_officer',
    name: 'Responsable des admissions',
    description: 'Admissions complètes, lecture des formations.',
    permissions: [
      'admissions.campaign.read',
      'admissions.campaign.manage',
      'admissions.application.read',
      'admissions.application.update_status',
      'admissions.application.review',
      'admissions.fee.confirm',
      'admissions.application.convert',
      'academics.structure.read',
    ],
  },
  {
    key: 'exams_officer',
    name: 'Responsable des examens',
    description: 'Évaluations, sessions d’examen, délibérations (sans validation officielle).',
    permissions: [
      'grades.assessment.manage',
      'grades.exam_session.manage',
      'grades.grade.read',
      'deliberations.deliberation.read',
      'deliberations.deliberation.manage',
      'academics.structure.read',
    ],
  },
  {
    key: 'internships_officer',
    name: 'Responsable des stages',
    description: 'Module Stages (et Santé si activé).',
    permissions: [
      'internships.company.manage',
      'internships.internship.manage',
      'internships.internship.read',
      'health.facility.manage',
      'health.rotation.manage',
      'health.logbook.validate',
    ],
  },
  {
    key: 'librarian',
    name: 'Bibliothécaire',
    description: 'Module Bibliothèque.',
    permissions: ['library.catalog.manage', 'library.loan.manage', 'library.resource.read'],
  },
  {
    key: 'hr_officer',
    name: 'Responsable RH',
    description: 'Module RH.',
    permissions: ['hr.employee.manage', 'hr.leave.approve'],
  },
  {
    key: 'it_officer',
    name: 'Responsable informatique',
    description: 'Utilisateurs (sans rôles financiers), journal d’audit en lecture.',
    permissions: [
      'users.user.read',
      'users.user.invite',
      'users.user.update',
      'users.user.deactivate',
      'users.session.revoke',
      'roles.role.read',
      'audit.log.read',
    ],
  },
  {
    key: 'supervisor',
    name: 'Surveillant',
    description: 'Présences : saisie pour plusieurs classes.',
    permissions: ['attendance.record.read', 'attendance.record.take'],
  },
  {
    key: 'cashier',
    name: 'Caissier',
    description: 'Encaissements et tenue de la caisse.',
    permissions: ['finance.payment.create', 'finance.cash.operate', 'finance.payment.read'],
  },
];

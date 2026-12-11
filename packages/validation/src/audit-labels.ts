/**
 * Libellés français des actions du journal d'audit (`<module>.<ressource>.<action>`), pour le journal et
 * l'activité récente du tableau de bord. Une action inconnue garde son code : rien n'est masqué.
 */
const RESOURCES: Record<string, string> = {
  settings: 'Paramètres de l’établissement',
  logo: 'Logo',
  emblem: 'Emblème',
  signatory: 'Signataire',
  campus: 'Campus',
  department: 'Département',
  room: 'Salle',
  academic_year: 'Année académique',
  academic_period: 'Période académique',
  numbering: 'Numérotation',
  module: 'Module',
  user: 'Utilisateur',
  invitation: 'Invitation',
  role: 'Rôle',
  assignment: 'Attribution de rôle',
  session: 'Session',
  password: 'Mot de passe',
  mfa: 'Double authentification',
  login: 'Connexion',
  email: 'Adresse e-mail',
  institution: 'Établissement',
  exceptional_access: 'Accès exceptionnel',
  degree: 'Diplôme',
  program: 'Formation',
  specialization: 'Spécialité',
  level: 'Niveau',
  class: 'Classe',
  teaching_unit: 'Unité d’enseignement',
  subject: 'Matière',
  curriculum: 'Maquette pédagogique',
  grading_rule: 'Règles de calcul',
  curriculum_subject: 'Matière de maquette',
  template: 'Modèle de document',
  document: 'Document officiel',
  request: 'Demande de document',
  card: 'Cartes d’étudiant',
  teacher: 'Enseignant',
  teacher_document: 'Pièce d’enseignant',
  contract: 'Contrat d’enseignant',
  availability: 'Disponibilités',
  unavailability: 'Indisponibilité',
  teaching_assignment: 'Affectation pédagogique',
  hours: 'Heures d’enseignement',
  vacation: 'État de vacation',
};

const ACTIONS: Record<string, string> = {
  created: 'création',
  updated: 'modification',
  deleted: 'suppression',
  archived: 'archivage',
  restored: 'restauration',
  enabled: 'activation',
  disabled: 'désactivation',
  activated: 'réactivation',
  deactivated: 'désactivation',
  opened: 'ouverture',
  closed: 'clôture',
  set_current: 'choix comme année courante',
  removed: 'retrait',
  file_updated: 'dépôt d’un fichier',
  accepted: 'acceptation',
  resent: 'renvoi',
  revoked: 'révocation',
  granted: 'attribution',
  entered: 'entrée',
  changed: 'changement',
  reset: 'réinitialisation',
  verified: 'vérification',
  failed: 'échec',
  succeeded: 'réussie',
  selected: 'choix',
  recovery_code_used: 'code de secours utilisé',
  permissions_updated: 'permissions modifiées',
  duplicated: 'duplication',
  new_version: 'nouvelle version',
  versioned: 'nouvelle version',
  retired: 'retrait',
  issued: 'émission',
  approved: 'validation',
  rejected: 'refus',
  cancelled: 'annulation',
  validated: 'validation',
  paid: 'paiement',
  ended: 'fin',
  declared: 'déclaration',
};

/** Actions dont la traduction mot à mot serait maladroite. */
const OVERRIDES: Record<string, string> = {
  'roles.assignment.granted': 'Rôle attribué',
  'roles.assignment.revoked': 'Rôle retiré',
  'roles.role.permissions_updated': 'Rôle : permissions modifiées',
  'auth.login.succeeded': 'Connexion réussie',
  'auth.login.failed': 'Échec de connexion',
  'users.invitation.created': 'Invitation envoyée',
  'documents.card.issued': 'Cartes d’étudiant émises',
};

export function auditActionLabel(action: string): string {
  const override = OVERRIDES[action];
  if (override) return override;
  const [, resource, verb] = action.split('.');
  const noun = resource ? RESOURCES[resource] : undefined;
  const what = verb ? ACTIONS[verb] : undefined;
  return noun && what ? `${noun} : ${what}` : action;
}

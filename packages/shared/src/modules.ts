/**
 * Registre des modules métier (PRD §2 et §6.4). Chaque module regroupe des permissions par leur préfixe
 * (`finance.invoice.create` → module `finance`). Les fonctions transverses (établissement, utilisateurs, rôles,
 * audit, tableau de bord, plateforme) ne sont pas des modules : elles sont toujours actives.
 * Ce fichier est la source : l'API le recopie dans la table `modules` au démarrage.
 */
export interface ModuleDefinition {
  code: string;
  name: string;
  description: string;
  version: string;
  /** Modules qui doivent être activés pour que celui-ci fonctionne. */
  dependencies: readonly string[];
  /** Préfixes de permissions appartenant au module. */
  permissionPrefixes: readonly string[];
}

export const MODULE_CATALOG = [
  {
    code: 'admissions',
    name: 'Admissions et candidatures',
    description: 'Campagnes, dossiers de candidature, décisions d’admission.',
    version: '1.0.0',
    dependencies: ['academics'],
    permissionPrefixes: ['admissions'],
  },
  {
    code: 'students',
    name: 'Gestion des étudiants',
    description: 'Dossiers étudiants, inscriptions administratives et pédagogiques.',
    version: '1.0.0',
    dependencies: ['academics'],
    permissionPrefixes: ['students'],
  },
  {
    code: 'academics',
    name: 'Gestion académique et pédagogique',
    description: 'Diplômes, formations, niveaux, classes, maquettes et règles de calcul.',
    version: '1.0.0',
    dependencies: [],
    permissionPrefixes: ['academics'],
  },
  {
    code: 'teachers',
    name: 'Gestion des enseignants',
    description: 'Enseignants, contrats, affectations et heures.',
    version: '1.0.0',
    dependencies: ['academics'],
    permissionPrefixes: ['teachers'],
  },
  {
    code: 'schedules',
    name: 'Emplois du temps',
    description: 'Planification des cours et détection des conflits.',
    version: '1.0.0',
    dependencies: ['academics', 'teachers'],
    permissionPrefixes: ['schedules'],
  },
  {
    code: 'attendance',
    name: 'Présences',
    description: 'Appel, absences, justificatifs et seuils d’alerte.',
    version: '1.0.0',
    dependencies: ['students', 'schedules'],
    permissionPrefixes: ['attendance'],
  },
  {
    code: 'grades',
    name: 'Évaluations et examens',
    description: 'Évaluations, sessions d’examen, saisie et validation des notes.',
    version: '1.0.0',
    dependencies: ['academics', 'students'],
    permissionPrefixes: ['grades'],
  },
  {
    code: 'deliberations',
    name: 'Notes et délibérations',
    description: 'Délibérations, décisions de jury, bulletins et publication des résultats.',
    version: '1.0.0',
    dependencies: ['grades'],
    permissionPrefixes: ['deliberations'],
  },
  {
    code: 'finance',
    name: 'Finances et comptabilité scolaire',
    description: 'Frais, factures, paiements, caisse, impayés et relances.',
    version: '1.0.0',
    dependencies: ['students'],
    permissionPrefixes: ['finance'],
  },
  {
    code: 'internships',
    name: 'Stages et entreprises',
    description: 'Entreprises partenaires, conventions et évaluations de stage.',
    version: '1.0.0',
    dependencies: ['students'],
    permissionPrefixes: ['internships'],
  },
  {
    code: 'library',
    name: 'Bibliothèque',
    description: 'Catalogue, prêts et ressources numériques.',
    version: '1.0.0',
    dependencies: [],
    permissionPrefixes: ['library'],
  },
  {
    code: 'hr',
    name: 'Ressources humaines',
    description: 'Personnel administratif et congés.',
    version: '1.0.0',
    dependencies: [],
    permissionPrefixes: ['hr'],
  },
  {
    code: 'facilities',
    name: 'Infrastructures et équipements',
    description: 'Équipements, maintenance et incidents.',
    version: '1.0.0',
    dependencies: [],
    permissionPrefixes: ['facilities'],
  },
  {
    code: 'communication',
    name: 'Communication et notifications',
    description: 'Annonces, messages, modèles et journal d’envoi.',
    version: '1.0.0',
    dependencies: [],
    permissionPrefixes: ['communication'],
  },
  {
    code: 'documents',
    name: 'Documents et diplômes',
    description: 'Attestations, cartes, diplômes et vérification en ligne.',
    version: '1.0.0',
    dependencies: ['students'],
    permissionPrefixes: ['documents'],
  },
  {
    code: 'student_portal',
    name: 'Portail étudiant',
    description: 'Espace de l’étudiant : notes, emploi du temps, paiements, documents.',
    version: '1.0.0',
    dependencies: ['students'],
    permissionPrefixes: [],
  },
  {
    code: 'teacher_portal',
    name: 'Portail enseignant',
    description: 'Espace de l’enseignant : cours, appel, saisie des notes.',
    version: '1.0.0',
    dependencies: ['teachers'],
    permissionPrefixes: [],
  },
  {
    code: 'guardian_portal',
    name: 'Portail parent',
    description: 'Suivi de l’étudiant par son parent ou tuteur.',
    version: '1.0.0',
    dependencies: ['students'],
    permissionPrefixes: [],
  },
  {
    code: 'reporting',
    name: 'Reporting et statistiques',
    description: 'Tableaux de bord, statistiques et exports.',
    version: '1.0.0',
    dependencies: [],
    permissionPrefixes: ['reporting'],
  },
  {
    code: 'alumni',
    name: 'Anciens étudiants',
    description: 'Annuaire des anciens et suivi de l’insertion professionnelle.',
    version: '1.0.0',
    dependencies: ['students'],
    permissionPrefixes: ['alumni'],
  },
  {
    code: 'health',
    name: 'Extension santé',
    description: 'Lieux de stage hospitaliers, rotations cliniques et carnets de stage (PRD §12).',
    version: '1.0.0',
    dependencies: ['internships'],
    permissionPrefixes: ['health'],
  },
] as const satisfies readonly ModuleDefinition[];

export type ModuleCode = (typeof MODULE_CATALOG)[number]['code'];

const BY_PREFIX = new Map<string, ModuleCode>(
  MODULE_CATALOG.flatMap((m) => m.permissionPrefixes.map((prefix) => [prefix, m.code] as const)),
);

export function isModuleCode(value: string): value is ModuleCode {
  return MODULE_CATALOG.some((m) => m.code === value);
}

/** Module d'une permission ; null pour une fonction transverse (toujours active). */
export function moduleOfPermission(code: string): ModuleCode | null {
  return BY_PREFIX.get(code.split('.')[0] ?? '') ?? null;
}

/**
 * Contrôle d'un changement d'activation : on n'active pas un module dont une dépendance est désactivée,
 * on ne désactive pas un module dont un module activé dépend. Renvoie les modules bloquants.
 */
export function activationBlockers(
  code: ModuleCode,
  enable: boolean,
  isEnabled: (code: ModuleCode) => boolean,
): ModuleCode[] {
  const module = MODULE_CATALOG.find((m) => m.code === code);
  if (!module) return [];
  if (enable)
    return (module.dependencies as readonly ModuleCode[]).filter((dep) => !isEnabled(dep));
  return MODULE_CATALOG.filter(
    (m) => isEnabled(m.code) && (m.dependencies as readonly string[]).includes(code),
  ).map((m) => m.code);
}

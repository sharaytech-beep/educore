import {
  Award,
  BarChart3,
  Banknote,
  BookMarked,
  BookOpenCheck,
  Briefcase,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock3,
  Database,
  FileBadge2,
  FolderLock,
  GraduationCap,
  HeartPulse,
  KeyRound,
  Landmark,
  Layers,
  LineChart,
  Mail,
  Megaphone,
  MessagesSquare,
  QrCode,
  Repeat2,
  School,
  Smartphone,
  University,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Workflow,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/**
 * Contenu de la page de présentation. Aucune statistique ni témoignage : uniquement ce que fait réellement EDUCORE
 * (modules livrés d'après PROJECT_STATUS.md ; `soon` : module prévu, pas encore livré).
 */

/** Captures réelles de l'application (données de démonstration du seed), dans public/images/dashboard. */
export const SHOTS = {
  dashboard: '/images/dashboard/tableau-de-bord.webp',
  students: '/images/dashboard/etudiants.webp',
  finances: '/images/dashboard/finances.webp',
  grades: '/images/dashboard/notes.webp',
  timetable: '/images/dashboard/emplois-du-temps.webp',
  reports: '/images/dashboard/rapports.webp',
  studentPortal: '/images/dashboard/portail-etudiant.webp',
  teacherPortal: '/images/dashboard/portail-enseignant.webp',
  parentPortal: '/images/dashboard/portail-parent.webp',
} as const;

/** Photographies (licence Unsplash), dans public/images/campus. */
export const PHOTOS = {
  student: '/images/campus/etudiant-ordinateur.webp',
  office: '/images/campus/gestion-administrative.webp',
  graduate: '/images/campus/diplome.webp',
  ceremony: '/images/campus/remise-des-diplomes.webp',
} as const;

export type Pillar = {
  id: string;
  icon: LucideIcon;
  title: string;
  text: string;
  shot: string;
  shotAlt: string;
};

export const PILLARS: Pillar[] = [
  {
    id: 'scolarite',
    icon: Users,
    title: 'Scolarité',
    text: 'Gérez les inscriptions, les dossiers étudiants, les parcours académiques et les diplômes en toute simplicité.',
    shot: SHOTS.students,
    shotAlt: 'Liste des étudiants dans EDUCORE',
  },
  {
    id: 'pedagogie',
    icon: BookOpenCheck,
    title: 'Pédagogie',
    text: 'Organisez les enseignements, gérez les programmes, suivez les évaluations et les résultats académiques.',
    shot: SHOTS.grades,
    shotAlt: 'Évaluations et notes dans EDUCORE',
  },
  {
    id: 'finances',
    icon: Wallet,
    title: 'Finances',
    text: 'Pilotez les paiements, les frais de scolarité, les dépenses, les budgets et les recouvrements.',
    shot: SHOTS.finances,
    shotAlt: 'Factures et échéances dans EDUCORE',
  },
  {
    id: 'communication',
    icon: Megaphone,
    title: 'Communication',
    text: 'Facilitez les échanges, diffusez les annonces et informez efficacement toute votre communauté universitaire.',
    shot: SHOTS.teacherPortal,
    shotAlt: 'Espace enseignant avec ses notifications',
  },
];

export type Feature = { icon: LucideIcon; title: string; text: string; soon?: boolean };

export const FAMILIES: Array<{ id: string; title: string; features: Feature[] }> = [
  {
    id: 'scolarite',
    title: 'Scolarité',
    features: [
      {
        icon: UserPlus,
        title: 'Admissions en ligne',
        text: 'Campagnes, dossier du candidat sur téléphone, pièces exigées, évaluation, décision et lettres PDF.',
      },
      {
        icon: Users,
        title: 'Étudiants et inscriptions',
        text: 'Matricules, inscriptions et réinscriptions, tuteurs, pièces, import Excel, historique des statuts.',
      },
      {
        icon: FileBadge2,
        title: 'Documents officiels',
        text: 'Attestations, certificats et cartes étudiantes avec QR code, vérifiables en ligne.',
      },
    ],
  },
  {
    id: 'pedagogie',
    title: 'Pédagogie',
    features: [
      {
        icon: Layers,
        title: 'Structure académique',
        text: 'Diplômes, filières, niveaux, classes, UE et matières ; LMD ou système classique.',
      },
      {
        icon: GraduationCap,
        title: 'Enseignants',
        text: 'Dossiers, affectations par classe et matière, charge horaire.',
      },
      {
        icon: CalendarClock,
        title: 'Emplois du temps',
        text: 'Séances, salles et enseignants sans conflit, export PDF et agenda.',
      },
      {
        icon: ClipboardCheck,
        title: 'Présences',
        text: 'Appel en un clic ou par QR code, justificatifs, seuils d’absences et alertes.',
      },
      {
        icon: BookOpenCheck,
        title: 'Notes et évaluations',
        text: 'Saisie par l’enseignant, barèmes, validation, verrouillage, sessions d’examen.',
      },
      {
        icon: Landmark,
        title: 'Délibérations et bulletins',
        text: 'Moyennes, crédits, compensation, rattrapage, relevés et bulletins au modèle de l’école.',
      },
    ],
  },
  {
    id: 'finances',
    title: 'Finances',
    features: [
      {
        icon: Wallet,
        title: 'Frais et facturation',
        text: 'Grilles tarifaires, échéanciers, factures à l’inscription, remises, bourses et tiers payeurs.',
      },
      {
        icon: Banknote,
        title: 'Paiements et caisse',
        text: 'Guichet, virement, paiement mobile, reçus avec QR code, caisse, clôture et relances des impayés.',
      },
    ],
  },
  {
    id: 'communication',
    title: 'Communication',
    features: [
      {
        icon: MessagesSquare,
        title: 'Notifications et messagerie',
        text: 'E-mail, SMS et WhatsApp, annonces ciblées, messagerie interne, alertes.',
      },
      {
        icon: Smartphone,
        title: 'Portails étudiant, parent, enseignant',
        text: 'Notes, absences, emploi du temps, paiements et documents sur téléphone, installables comme une application.',
      },
    ],
  },
  {
    id: 'pilotage',
    title: 'Pilotage',
    features: [
      {
        icon: BarChart3,
        title: 'Tableau de bord et rapports',
        text: 'Effectifs, réussite, présence, recouvrement ; filtres, comparaisons annuelles, exports Excel et PDF.',
      },
      {
        icon: Building2,
        title: 'Établissement et campus',
        text: 'Plusieurs campus, années académiques, couleurs et documents à votre image.',
      },
      {
        icon: UserCog,
        title: 'Utilisateurs et droits',
        text: 'Rôles prêts à l’emploi, droits ajustables, journal des opérations sensibles.',
      },
    ],
  },
  {
    id: 'bientot',
    title: 'Bientôt disponible',
    features: [
      {
        icon: HeartPulse,
        title: 'Stages hospitaliers',
        text: 'Terrains de stage, rotations par service, carnet de compétences validé par l’encadreur.',
        soon: true,
      },
      {
        icon: Briefcase,
        title: 'Stages et entreprises',
        text: 'Partenaires, conventions, suivi du stage, soutenances.',
        soon: true,
      },
      {
        icon: BookMarked,
        title: 'Bibliothèque',
        text: 'Catalogue, emprunts et retours, bibliothèque numérique par formation.',
        soon: true,
      },
      {
        icon: UserCog,
        title: 'Ressources humaines',
        text: 'Personnel, contrats, congés et absences, export vers la paie.',
        soon: true,
      },
      {
        icon: Wrench,
        title: 'Infrastructures',
        text: 'Bâtiments, équipements, maintenance et signalement d’incidents.',
        soon: true,
      },
      {
        icon: Award,
        title: 'Alumni et insertion',
        text: 'Espace des diplômés, offres d’emploi, insertion professionnelle.',
        soon: true,
      },
    ],
  },
];

export const ADVANTAGES: Array<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: Database,
    title: 'Centralisation des informations',
    text: 'Un seul dossier par étudiant, partagé par la scolarité, la pédagogie et la comptabilité.',
  },
  {
    icon: Workflow,
    title: 'Automatisation des tâches administratives',
    text: 'L’inscription crée la facture, le paiement produit le reçu, la note validée nourrit le bulletin.',
  },
  {
    icon: Repeat2,
    title: 'Moins de tâches répétitives',
    text: 'Import Excel, réinscription en masse, documents générés au modèle de l’établissement.',
  },
  {
    icon: GraduationCap,
    title: 'Meilleur suivi des étudiants',
    text: 'Absences, notes et situation financière visibles au même endroit, avec alertes.',
  },
  {
    icon: Banknote,
    title: 'Maîtrise des opérations financières',
    text: 'Montants en FCFA exacts, aucun paiement effacé, chaque annulation motivée.',
  },
  {
    icon: LineChart,
    title: 'Meilleure prise de décision',
    text: 'Indicateurs calculés en base, filtrables par campus, formation et année.',
  },
  {
    icon: Clock3,
    title: 'Accès rapide aux informations',
    text: 'Recherche globale, portails sur téléphone, exports Excel et PDF en un clic.',
  },
];

export const INSTITUTIONS: Array<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: University,
    title: 'Universités',
    text: 'Plusieurs facultés et campus, système LMD, crédits et délibérations.',
  },
  {
    icon: Building2,
    title: 'Instituts supérieurs',
    text: 'Filières professionnalisantes, stages, suivi rapproché des promotions.',
  },
  {
    icon: Briefcase,
    title: 'Écoles professionnelles',
    text: 'Santé, gestion, informatique : programmes, évaluations et documents au modèle de l’école.',
  },
  {
    icon: Award,
    title: 'Grandes écoles',
    text: 'Admissions sélectives en ligne, dossiers complets, résultats et diplômes traçables.',
  },
  {
    icon: School,
    title: 'Établissements privés',
    text: 'Frais de scolarité, échéanciers, relances et caisse sous contrôle.',
  },
];

export const SECURITY: Array<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: KeyRound,
    title: 'Gestion des accès',
    text: 'Chaque personne se connecte avec son propre compte ; les sessions sont contrôlées par le serveur.',
  },
  {
    icon: UserCog,
    title: 'Permissions utilisateurs',
    text: 'Rôles prêts à l’emploi et droits ajustables : chacun ne voit que ce qui le concerne.',
  },
  {
    icon: Mail,
    title: 'Protection des comptes',
    text: 'Code de connexion envoyé par e-mail pour les profils sensibles, tentatives limitées.',
  },
  {
    icon: Database,
    title: 'Organisation des données',
    text: 'Les données de chaque établissement sont séparées ; rien n’est supprimé sans trace.',
  },
  {
    icon: FolderLock,
    title: 'Confidentialité des informations',
    text: 'Les fichiers ne sont remis qu’après contrôle des droits ; les opérations sensibles sont journalisées.',
  },
  {
    icon: QrCode,
    title: 'Documents vérifiables',
    text: 'Attestations, reçus et cartes portent un QR code vérifiable sur une page publique.',
  },
];

export const SPACES: Array<{
  id: string;
  label: string;
  title: string;
  text: string;
  shot: string;
}> = [
  {
    id: 'administration',
    label: 'Administration',
    title: 'Le tableau de bord de la direction',
    text: 'Effectifs, candidatures, réussite, recettes et impayés de l’année, calculés en base et filtrables par campus.',
    shot: SHOTS.dashboard,
  },
  {
    id: 'scolarite',
    label: 'Scolarité',
    title: 'Les dossiers étudiants, sans ressaisie',
    text: 'Recherche, filtres par formation et classe, inscriptions, réinscription en masse et exports.',
    shot: SHOTS.students,
  },
  {
    id: 'pedagogie',
    label: 'Pédagogie',
    title: 'Les évaluations, de la saisie à la validation',
    text: 'Barèmes, coefficients, validation et verrouillage des notes, corrections motivées et tracées.',
    shot: SHOTS.grades,
  },
  {
    id: 'emplois-du-temps',
    label: 'Emplois du temps',
    title: 'Un planning sans conflit',
    text: 'Séances par classe, enseignant et salle ; les conflits sont refusés par le serveur. Export PDF et agenda.',
    shot: SHOTS.timetable,
  },
  {
    id: 'finances',
    label: 'Finances',
    title: 'Factures, échéances et retards',
    text: 'Facturation à l’inscription, échéanciers, reçus, caisse et relances, en FCFA sans centimes.',
    shot: SHOTS.finances,
  },
  {
    id: 'rapports',
    label: 'Rapports',
    title: 'Des rapports prêts à présenter',
    text: 'Indicateurs administratifs, pédagogiques et financiers, comparaisons annuelles, exports Excel et PDF.',
    shot: SHOTS.reports,
  },
];

export const NAV_FEATURES = [
  { href: '#scolarite', label: 'Scolarité', text: 'Admissions, inscriptions, documents' },
  { href: '#pedagogie', label: 'Pédagogie', text: 'Cours, notes, délibérations' },
  { href: '#finances', label: 'Finances', text: 'Frais, paiements, caisse' },
  { href: '#communication', label: 'Communication', text: 'Annonces, portails, alertes' },
  { href: '#apercu', label: 'Aperçu de l’interface', text: 'Captures de l’application' },
  { href: '#bientot', label: 'Bientôt disponible', text: 'Les prochains modules' },
] as const;

export const NAV_AUDIENCES = INSTITUTIONS.map((i) => ({
  href: '#pour-qui',
  label: i.title,
  text: i.text.split(',')[0] ?? i.text,
}));

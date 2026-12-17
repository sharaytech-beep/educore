import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

/**
 * Module 16 : communication et notifications (PRD Module 14, §11). Catalogue des événements notifiés, modèles par
 * événement et par canal (variables `{{nom}}`), préférences, annonces, messagerie, journal des envois.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .transform((v) => (v === '' ? null : v))
    .nullish();

const required = (max: number) =>
  z
    .string({ error: 'Ce champ est obligatoire.' })
    .trim()
    .min(1, 'Ce champ est obligatoire.')
    .max(max, `${max} caractères au maximum.`);

// ─── Canaux ────────────────────────────────────────────────────────────────────

export const NOTIFICATION_CHANNELS = ['in_app', 'email', 'sms', 'whatsapp'] as const;
export type NotificationChannelKey = (typeof NOTIFICATION_CHANNELS)[number];
export const NOTIFICATION_CHANNEL_LABELS: Record<NotificationChannelKey, string> = {
  in_app: 'Notification',
  email: 'E-mail',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
};
/** Canaux externes : passent par la file d'envoi et le journal de livraison. */
export const EXTERNAL_CHANNELS = ['email', 'sms', 'whatsapp'] as const;
export type ExternalChannel = (typeof EXTERNAL_CHANNELS)[number];

export interface ChannelStatusDto {
  channel: NotificationChannelKey;
  label: string;
  available: boolean;
  /** Raison de l'indisponibilité (clés absentes, fournisseur non choisi). */
  reason: string | null;
}

// ─── Catalogue des événements ─────────────────────────────────────────────────

export interface TemplateVariable {
  key: string;
  label: string;
  example: string;
}

export interface EventTemplateDefault {
  /** Titre de la notification ou objet de l'e-mail (absent pour SMS et WhatsApp). */
  subject?: string;
  body: string;
}

export interface CommunicationEventDef {
  label: string;
  description: string;
  /** Destinataires, en clair (affiché dans les réglages). */
  audience: string;
  group:
    | 'admissions'
    | 'scolarite'
    | 'finances'
    | 'pedagogie'
    | 'communication'
    | 'personnel'
    | 'logistique'
    | 'anciens';
  /** Obligatoire : les préférences de l'utilisateur ne s'appliquent pas. */
  mandatory: boolean;
  /** Canaux actifs tant que l'établissement n'a pas personnalisé le modèle du canal. */
  defaultChannels: NotificationChannelKey[];
  variables: TemplateVariable[];
  defaults: Record<NotificationChannelKey, EventTemplateDefault>;
}

const PERSON: TemplateVariable[] = [
  { key: 'prenom', label: 'Prénom du destinataire', example: 'Awa' },
  { key: 'nom', label: 'Nom du destinataire', example: 'DIOP' },
  { key: 'etablissement', label: 'Nom de l’établissement', example: 'IUP-Santé' },
];
const STUDENT: TemplateVariable[] = [
  { key: 'etudiant', label: 'Étudiant concerné (prénom et nom)', example: 'Awa DIOP' },
  { key: 'matricule', label: 'Matricule', example: 'ETU2600005' },
];

export const COMMUNICATION_EVENTS = {
  'admissions.application_status': {
    label: 'Suivi de candidature',
    description:
      'Chaque étape visible du dossier : soumis, en étude, accepté, refusé, liste d’attente…',
    audience: 'Le candidat (adresse e-mail du dossier)',
    group: 'admissions',
    mandatory: true,
    defaultChannels: ['email'],
    variables: [
      ...PERSON,
      { key: 'numero', label: 'Numéro du dossier', example: 'CAND-2026-000012' },
      { key: 'statut', label: 'Nouveau statut', example: 'Accepté' },
      { key: 'message', label: 'Message de l’établissement', example: 'Bienvenue !' },
      { key: 'lien', label: 'Lien vers le dossier', example: 'https://…/candidater/iup' },
    ],
    defaults: {
      in_app: { subject: 'Candidature : {{statut}}', body: 'Dossier {{numero}} : {{statut}}.' },
      email: {
        subject: '{{etablissement}} — votre candidature : {{statut}}',
        body: 'Bonjour {{prenom}},\n\nLe statut de votre dossier {{numero}} est désormais : {{statut}}.\n\n{{message}}\n\nSuivre votre dossier : {{lien}}',
      },
      sms: { body: '{{etablissement}} : votre dossier {{numero}} est {{statut}}.' },
      whatsapp: { body: 'Bonjour {{prenom}}, votre dossier {{numero}} est {{statut}}.' },
    },
  },
  'admissions.application_submitted': {
    label: 'Nouvelle candidature',
    description: 'Un dossier de candidature vient d’être soumis.',
    audience: 'Les responsables des admissions',
    group: 'admissions',
    mandatory: false,
    defaultChannels: ['in_app'],
    variables: [
      ...PERSON,
      { key: 'candidat', label: 'Nom du candidat', example: 'Moussa NDIAYE' },
      { key: 'numero', label: 'Numéro du dossier', example: 'CAND-2026-000012' },
      { key: 'formation', label: 'Formation demandée', example: 'Licence Génie logiciel' },
    ],
    defaults: {
      in_app: {
        subject: 'Nouvelle candidature : {{candidat}}',
        body: 'Dossier {{numero}} pour {{formation}}.',
      },
      email: {
        subject: 'Nouvelle candidature : {{candidat}}',
        body: 'Bonjour {{prenom}},\n\nLe dossier {{numero}} de {{candidat}} ({{formation}}) vient d’être soumis.',
      },
      sms: { body: 'Nouvelle candidature {{numero}} : {{candidat}}, {{formation}}.' },
      whatsapp: { body: 'Nouvelle candidature {{numero}} : {{candidat}}, {{formation}}.' },
    },
  },
  'students.enrollment_created': {
    label: 'Inscription validée',
    description: 'L’inscription de l’étudiant pour l’année est enregistrée.',
    audience: 'L’étudiant et ses parents/tuteurs',
    group: 'scolarite',
    mandatory: true,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'formation', label: 'Formation', example: 'Licence Génie logiciel' },
      { key: 'niveau', label: 'Niveau', example: 'L3' },
      { key: 'annee', label: 'Année académique', example: '2026-2027' },
    ],
    defaults: {
      in_app: {
        subject: 'Inscription validée',
        body: '{{etudiant}} est inscrit(e) en {{formation}} ({{niveau}}), {{annee}}.',
      },
      email: {
        subject: '{{etablissement}} — inscription validée',
        body: 'Bonjour {{prenom}},\n\nL’inscription de {{etudiant}} (matricule {{matricule}}) en {{formation}}, niveau {{niveau}}, pour l’année {{annee}} est validée.',
      },
      sms: {
        body: '{{etablissement}} : inscription de {{etudiant}} validée, {{formation}} {{niveau}}.',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, l’inscription de {{etudiant}} en {{formation}} ({{annee}}) est validée.',
      },
    },
  },
  'finance.payment_received': {
    label: 'Paiement reçu',
    description: 'Un paiement est enregistré (guichet ou en ligne).',
    audience: 'L’étudiant et ses parents/tuteurs autorisés à voir les finances',
    group: 'finances',
    mandatory: false,
    defaultChannels: ['in_app', 'email', 'sms'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'montant', label: 'Montant payé', example: '200 000' },
      { key: 'reference', label: 'Numéro du reçu', example: 'REC-2026-000001' },
      { key: 'solde', label: 'Solde restant dû', example: '300 000' },
      { key: 'date', label: 'Date du paiement', example: '11/12/2026' },
    ],
    defaults: {
      in_app: {
        subject: 'Paiement reçu : {{montant}} FCFA',
        body: 'Reçu {{reference}}. Solde restant : {{solde}} FCFA.',
      },
      email: {
        subject: '{{etablissement}} — paiement reçu',
        body: 'Bonjour {{prenom}},\n\nVotre paiement de {{montant}} FCFA a bien été enregistré le {{date}} (reçu {{reference}}). Votre nouveau solde est de {{solde}} FCFA.',
      },
      sms: {
        body: 'Bonjour {{prenom}}, votre paiement de {{montant}} FCFA a bien été enregistré. Votre nouveau solde est de {{solde}} FCFA.',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, votre paiement de {{montant}} FCFA a bien été enregistré (reçu {{reference}}). Nouveau solde : {{solde}} FCFA.',
      },
    },
  },
  'finance.payment_overdue': {
    label: 'Paiement en retard',
    description: 'Une échéance a dépassé sa date limite sans être réglée.',
    audience: 'L’étudiant et ses parents/tuteurs autorisés à voir les finances',
    group: 'finances',
    mandatory: true,
    defaultChannels: ['in_app', 'email', 'sms'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'montant', label: 'Montant échu', example: '400 000' },
      { key: 'facture', label: 'Numéro de facture', example: 'FAC-2026-000009' },
      { key: 'echeance', label: 'Date limite', example: '30/11/2026' },
      { key: 'jours', label: 'Jours de retard', example: '11' },
    ],
    defaults: {
      in_app: {
        subject: 'Échéance en retard : {{montant}} FCFA',
        body: 'Facture {{facture}}, échéance du {{echeance}}.',
      },
      email: {
        subject: '{{etablissement}} — échéance en retard',
        body: 'Bonjour {{prenom}},\n\nL’échéance du {{echeance}} de la facture {{facture}} ({{etudiant}}) n’est pas réglée : {{montant}} FCFA restent dus. Merci de régulariser au plus tôt.',
      },
      sms: {
        body: '{{etablissement}} : échéance du {{echeance}} non réglée, {{montant}} FCFA dus (facture {{facture}}).',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, l’échéance du {{echeance}} ({{montant}} FCFA, facture {{facture}}) n’est pas réglée.',
      },
    },
  },
  'hr.leave_decided': {
    label: 'Décision sur une demande de congé',
    description: 'Les ressources humaines accordent ou refusent une demande de congé (module 23).',
    audience: 'L’employé qui a demandé le congé (compte relié à sa fiche)',
    group: 'personnel',
    mandatory: true,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      { key: 'conge', label: 'Type de congé', example: 'Congé annuel' },
      { key: 'debut', label: 'Premier jour', example: '06/01/2027' },
      { key: 'fin', label: 'Dernier jour', example: '17/01/2027' },
      { key: 'jours', label: 'Jours ouvrés', example: '10' },
      { key: 'decision', label: 'Décision', example: 'accordé' },
      { key: 'motif', label: 'Commentaire ou motif du refus', example: 'Période de rentrée' },
    ],
    defaults: {
      in_app: {
        subject: '{{conge}} {{decision}}',
        body: 'Du {{debut}} au {{fin}} ({{jours}} jours ouvrés). {{motif}}',
      },
      email: {
        subject: '{{etablissement}} — votre demande de congé',
        body: 'Bonjour {{prenom}},\n\nVotre demande de {{conge}} du {{debut}} au {{fin}} ({{jours}} jours ouvrés) est {{decision}}.\n{{motif}}\n\nLe détail est dans EDUCORE, rubrique « Mes congés ».',
      },
      sms: {
        body: '{{etablissement}} : votre {{conge}} du {{debut}} au {{fin}} est {{decision}}. {{motif}}',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, votre demande de {{conge}} du {{debut}} au {{fin}} ({{jours}} jours ouvrés) est {{decision}}. {{motif}}',
      },
    },
  },
  'facilities.incident_reported': {
    label: 'Nouvel incident signalé',
    description: 'Un membre du personnel signale un problème de salle ou de matériel (module 23).',
    audience: 'Les responsables des infrastructures (gestion des équipements)',
    group: 'logistique',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      { key: 'incident', label: 'Titre de l’incident', example: 'Vidéoprojecteur en panne' },
      { key: 'lieu', label: 'Lieu ou matériel', example: 'Amphi A · Bâtiment A' },
      { key: 'priorite', label: 'Priorité', example: 'Haute' },
      { key: 'declarant', label: 'Signalé par', example: 'Awa Ndiaye' },
    ],
    defaults: {
      in_app: {
        subject: 'Incident : {{incident}}',
        body: '{{lieu}} · priorité {{priorite}} · signalé par {{declarant}}.',
      },
      email: {
        subject: '{{etablissement}} — incident signalé : {{incident}}',
        body: 'Bonjour {{prenom}},\n\n{{declarant}} a signalé un incident : {{incident}}.\nLieu ou matériel : {{lieu}}\nPriorité : {{priorite}}\n\nLe détail est dans EDUCORE, rubrique « Infrastructures › Incidents ».',
      },
      sms: {
        body: '{{etablissement}} : incident « {{incident}} » ({{lieu}}), priorité {{priorite}}.',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, nouvel incident « {{incident}} » ({{lieu}}), priorité {{priorite}}, signalé par {{declarant}}.',
      },
    },
  },
  'facilities.incident_closed': {
    label: 'Incident traité',
    description: 'La logistique résout un incident signalé ou le classe sans suite (module 23).',
    audience: 'La personne qui a signalé l’incident',
    group: 'logistique',
    mandatory: true,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      { key: 'incident', label: 'Titre de l’incident', example: 'Vidéoprojecteur en panne' },
      { key: 'etat', label: 'Issue', example: 'résolu' },
      { key: 'reponse', label: 'Ce qui a été fait', example: 'Lampe remplacée' },
    ],
    defaults: {
      in_app: {
        subject: 'Incident {{etat}} : {{incident}}',
        body: '{{reponse}}',
      },
      email: {
        subject: '{{etablissement}} — votre signalement : {{incident}}',
        body: 'Bonjour {{prenom}},\n\nL’incident que vous avez signalé (« {{incident}} ») est {{etat}}.\n{{reponse}}\n\nMerci pour votre signalement.',
      },
      sms: {
        body: '{{etablissement}} : votre signalement « {{incident}} » est {{etat}}. {{reponse}}',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, votre signalement « {{incident}} » est {{etat}}. {{reponse}}',
      },
    },
  },
  'alumni.offer_published': {
    label: 'Nouvelle offre pour les anciens',
    description:
      'L’établissement publie une offre d’emploi ou de stage pour ses anciens étudiants (module 23).',
    audience:
      'Les anciens qui ont accepté de recevoir les offres (de la formation visée, s’il y en a une)',
    group: 'anciens',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      { key: 'offre', label: 'Intitulé de l’offre', example: 'Infirmier(ère) diplômé(e) d’État' },
      { key: 'type', label: 'Type', example: 'emploi' },
      { key: 'organisation', label: 'Employeur', example: 'Hôpital Principal de Dakar' },
      { key: 'lieu', label: 'Lieu', example: 'Dakar' },
    ],
    defaults: {
      in_app: {
        subject: 'Offre de {{type}} : {{offre}}',
        body: '{{organisation}}, {{lieu}}.',
      },
      email: {
        subject: '{{etablissement}} — offre de {{type}} : {{offre}}',
        body: 'Bonjour {{prenom}},\n\nUne nouvelle offre de {{type}} est publiée pour les anciens : « {{offre}} », chez {{organisation}} ({{lieu}}).\nConsultez-la dans votre espace anciens.\n\nVous recevez ce message parce que vous avez accepté de recevoir les offres ; vous pouvez changer ce choix dans votre profil.',
      },
      sms: {
        body: '{{etablissement}} : offre de {{type}} « {{offre}} » chez {{organisation}}. Détails dans votre espace anciens.',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, nouvelle offre de {{type}} : « {{offre}} » chez {{organisation}} ({{lieu}}). Détails dans votre espace anciens.',
      },
    },
  },
  'finance.payment_declaration_rejected': {
    label: 'Paiement déclaré refusé',
    description:
      'Le service financier refuse un paiement Mobile Money déclaré avec capture d’écran (D-91).',
    audience: 'L’étudiant et ses parents/tuteurs autorisés à voir les finances',
    group: 'finances',
    mandatory: true,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'montant', label: 'Montant déclaré', example: '200 000' },
      { key: 'mode', label: 'Mode de paiement', example: 'Wave' },
      { key: 'transaction', label: 'Référence de la transaction', example: 'T7K2M9P4QX' },
      { key: 'motif', label: 'Motif du refus', example: 'Transaction introuvable sur le compte' },
    ],
    defaults: {
      in_app: {
        subject: 'Paiement déclaré refusé : {{montant}} FCFA',
        body: '{{mode}}, transaction {{transaction}}. Motif : {{motif}}',
      },
      email: {
        subject: '{{etablissement}} — paiement déclaré refusé',
        body: 'Bonjour {{prenom}},\n\nLe paiement {{mode}} de {{montant}} FCFA que vous avez déclaré (transaction {{transaction}}) n’a pas pu être validé.\nMotif : {{motif}}\n\nVous pouvez le déclarer de nouveau depuis votre espace, ou contacter le service financier.',
      },
      sms: {
        body: '{{etablissement}} : paiement {{mode}} de {{montant}} FCFA refusé. Motif : {{motif}}',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, votre paiement {{mode}} de {{montant}} FCFA (transaction {{transaction}}) n’a pas été validé. Motif : {{motif}}',
      },
    },
  },
  'finance.payment_reminder': {
    label: 'Relance de paiement',
    description: 'Relance manuelle ou automatique (paliers des réglages financiers).',
    audience: 'L’étudiant et ses parents/tuteurs autorisés à voir les finances',
    group: 'finances',
    mandatory: true,
    defaultChannels: ['in_app', 'email', 'sms'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'solde', label: 'Reste dû', example: '700 000' },
      { key: 'echu', label: 'Montant échu', example: '400 000' },
      { key: 'echeances', label: 'Échéances en retard', example: 'FAC-2026-000009 du 30/11/2026' },
      { key: 'message', label: 'Message complémentaire', example: 'Merci de régulariser.' },
    ],
    defaults: {
      in_app: {
        subject: 'Relance : {{solde}} FCFA restant dus',
        body: 'Dont {{echu}} FCFA échus. {{message}}',
      },
      email: {
        subject: '{{etablissement}} — relance de paiement',
        body: 'Bonjour {{prenom}},\n\nNous vous rappelons que {{solde}} FCFA restent dus pour {{etudiant}}, dont {{echu}} FCFA échus ({{echeances}}).\n\n{{message}}',
      },
      sms: {
        body: '{{etablissement}} : {{solde}} FCFA restent dus pour {{etudiant}}, dont {{echu}} FCFA échus. {{message}}',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, {{solde}} FCFA restent dus pour {{etudiant}}, dont {{echu}} FCFA échus.',
      },
    },
  },
  'academics.material_published': {
    label: 'Nouveau support ou exercice',
    description:
      'Un enseignant publie un support de cours ou un exercice à rendre pour la classe (espace étudiant, Cours).',
    audience: 'Les étudiants de la classe',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'titre', label: 'Titre', example: 'Exercice 3 — Pharmacologie' },
      { key: 'type', label: 'Type', example: 'exercice à rendre' },
      { key: 'matiere', label: 'Matière', example: 'Pharmacologie' },
      {
        key: 'echeance',
        label: 'Date limite (exercice)',
        example: 'à rendre avant le 20/12/2026 23:59',
      },
    ],
    defaults: {
      in_app: {
        subject: 'Nouveau : {{titre}}',
        body: '{{type}} en {{matiere}} {{echeance}}.',
      },
      email: {
        subject: '{{etablissement}} — {{type}} : {{titre}}',
        body: 'Bonjour {{prenom}},\n\nNouveau {{type}} en {{matiere}} : « {{titre}} » {{echeance}}.\nRetrouvez-le dans votre espace étudiant, rubrique Cours.',
      },
      sms: { body: '{{etablissement}} : {{type}} « {{titre}} » {{echeance}}.' },
      whatsapp: { body: 'Bonjour {{prenom}}, nouveau {{type}} : « {{titre}} » {{echeance}}.' },
    },
  },
  'academics.submission_reviewed': {
    label: 'Rendu commenté',
    description: 'L’enseignant a commenté le travail rendu par l’étudiant pour un exercice.',
    audience: 'L’étudiant',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'titre', label: 'Exercice', example: 'Exercice 3 — Pharmacologie' },
    ],
    defaults: {
      in_app: {
        subject: 'Rendu commenté : {{titre}}',
        body: 'Votre enseignant a commenté votre travail.',
      },
      email: {
        subject: '{{etablissement}} — rendu commenté : {{titre}}',
        body: 'Bonjour {{prenom}},\n\nVotre enseignant a commenté votre travail pour « {{titre}} ». Retrouvez son commentaire dans votre espace étudiant, rubrique Cours.',
      },
      sms: { body: '{{etablissement}} : votre rendu « {{titre}} » a été commenté.' },
      whatsapp: { body: 'Bonjour {{prenom}}, votre rendu « {{titre}} » a été commenté.' },
    },
  },
  'grades.assessment_validated': {
    label: 'Nouvelle note',
    description: 'Les notes d’une évaluation sont validées et visibles.',
    audience: 'Les étudiants de la classe et leurs parents/tuteurs autorisés à voir les résultats',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'evaluation', label: 'Évaluation', example: 'Devoir 1' },
      { key: 'matiere', label: 'Matière ou UE', example: 'Algorithmique' },
      { key: 'classe', label: 'Classe', example: 'LSIO 3' },
    ],
    defaults: {
      in_app: { subject: 'Nouvelle note : {{matiere}}', body: '{{evaluation}} — {{etudiant}}.' },
      email: {
        subject: '{{etablissement}} — nouvelle note',
        body: 'Bonjour {{prenom}},\n\nLes notes de « {{evaluation}} » ({{matiere}}, {{classe}}) sont disponibles.',
      },
      sms: { body: '{{etablissement}} : note de {{evaluation}} ({{matiere}}) disponible.' },
      whatsapp: {
        body: 'Bonjour {{prenom}}, la note de {{evaluation}} ({{matiere}}) est disponible.',
      },
    },
  },
  'grades.claim_submitted': {
    label: 'Réclamation sur une note',
    description: 'Un étudiant conteste sa note d’une évaluation validée.',
    audience: 'Les enseignants de la matière (à défaut, la direction des études)',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      { key: 'etudiant', label: 'Étudiant', example: 'Awa DIOP' },
      { key: 'evaluation', label: 'Évaluation', example: 'Devoir 1' },
      { key: 'matiere', label: 'Matière ou UE', example: 'Pharmacologie' },
      { key: 'classe', label: 'Classe', example: 'LSIO 3' },
    ],
    defaults: {
      in_app: {
        subject: 'Réclamation : {{evaluation}}',
        body: '{{etudiant}} ({{classe}}) conteste sa note en {{matiere}}.',
      },
      email: {
        subject: '{{etablissement}} — réclamation sur une note',
        body: 'Bonjour {{prenom}},\n\n{{etudiant}} ({{classe}}) a déposé une réclamation sur sa note de « {{evaluation}} » ({{matiere}}). Merci d’y répondre depuis la page Réclamations.',
      },
      sms: { body: '{{etablissement}} : réclamation de {{etudiant}} sur {{evaluation}}.' },
      whatsapp: {
        body: 'Bonjour {{prenom}}, {{etudiant}} a déposé une réclamation sur {{evaluation}} ({{matiere}}).',
      },
    },
  },
  'grades.claim_answered': {
    label: 'Réponse à une réclamation',
    description: 'L’enseignant a répondu à la réclamation de l’étudiant sur sa note.',
    audience: 'L’étudiant',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'evaluation', label: 'Évaluation', example: 'Devoir 1' },
      {
        key: 'decision',
        label: 'Décision',
        example: 'fondée : la note corrigée attend l’approbation de la direction',
      },
    ],
    defaults: {
      in_app: {
        subject: 'Réclamation {{evaluation}}',
        body: 'Votre réclamation est {{decision}}.',
      },
      email: {
        subject: '{{etablissement}} — réponse à votre réclamation',
        body: 'Bonjour {{prenom}},\n\nVotre réclamation sur « {{evaluation}} » est {{decision}}. Retrouvez la réponse de l’enseignant dans votre espace étudiant, rubrique Notes.',
      },
      sms: { body: '{{etablissement}} : réclamation {{evaluation}} {{decision}}.' },
      whatsapp: {
        body: 'Bonjour {{prenom}}, votre réclamation sur {{evaluation}} est {{decision}}.',
      },
    },
  },
  'results.published': {
    label: 'Résultats publiés',
    description: 'Les résultats d’une délibération sont publiés.',
    audience: 'Les étudiants délibérés et leurs parents/tuteurs autorisés à voir les résultats',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'deliberation', label: 'Délibération', example: 'Semestre 1' },
      { key: 'classe', label: 'Classe', example: 'LSIO 3' },
    ],
    defaults: {
      in_app: { subject: 'Résultats publiés', body: '{{deliberation}} — {{classe}}.' },
      email: {
        subject: '{{etablissement}} — résultats publiés',
        body: 'Bonjour {{prenom}},\n\nLes résultats de « {{deliberation}} » ({{classe}}) sont publiés.',
      },
      sms: { body: '{{etablissement}} : résultats de {{deliberation}} ({{classe}}) publiés.' },
      whatsapp: { body: 'Bonjour {{prenom}}, les résultats de {{deliberation}} sont publiés.' },
    },
  },
  'attendance.absence_recorded': {
    label: 'Absence enregistrée',
    description: 'L’étudiant est noté absent à l’appel d’une séance.',
    audience: 'L’étudiant et ses parents/tuteurs autorisés à voir les présences',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'matiere', label: 'Matière', example: 'Algorithmique' },
      { key: 'date', label: 'Date de la séance', example: '11/12/2026' },
      { key: 'heure', label: 'Heure de début', example: '08:00' },
    ],
    defaults: {
      in_app: {
        subject: 'Absence enregistrée',
        body: '{{etudiant}} — {{matiere}}, {{date}} à {{heure}}.',
      },
      email: {
        subject: '{{etablissement}} — absence enregistrée',
        body: 'Bonjour {{prenom}},\n\n{{etudiant}} a été noté(e) absent(e) au cours de {{matiere}} du {{date}} à {{heure}}. Un justificatif peut être déposé auprès de la scolarité.',
      },
      sms: {
        body: '{{etablissement}} : {{etudiant}} absent(e) en {{matiere}} le {{date}} à {{heure}}.',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, {{etudiant}} a été noté(e) absent(e) en {{matiere}} le {{date}} à {{heure}}.',
      },
    },
  },
  'attendance.threshold_reached': {
    label: 'Seuil d’absences atteint',
    description: 'Un seuil d’absences ou de retards de la formation est atteint.',
    audience: 'L’étudiant et ses parents/tuteurs autorisés à voir les présences',
    group: 'pedagogie',
    mandatory: true,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'indicateur', label: 'Indicateur', example: 'Absences' },
      { key: 'valeur', label: 'Valeur atteinte', example: '6' },
      { key: 'seuil', label: 'Seuil', example: '5' },
    ],
    defaults: {
      in_app: {
        subject: 'Seuil atteint : {{indicateur}}',
        body: '{{etudiant}} : {{valeur}} (seuil {{seuil}}).',
      },
      email: {
        subject: '{{etablissement}} — seuil d’absences atteint',
        body: 'Bonjour {{prenom}},\n\n{{etudiant}} a atteint le seuil « {{indicateur}} » : {{valeur}} pour un seuil de {{seuil}}. Merci de prendre contact avec la scolarité.',
      },
      sms: {
        body: '{{etablissement}} : {{etudiant}} a atteint le seuil {{indicateur}} ({{valeur}}).',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, {{etudiant}} a atteint le seuil {{indicateur}} : {{valeur}} (seuil {{seuil}}).',
      },
    },
  },
  'schedule.changed': {
    label: 'Changement d’emploi du temps',
    description: 'Séance ajoutée, déplacée ou annulée.',
    audience: 'Les étudiants de la classe et les enseignants concernés',
    group: 'pedagogie',
    mandatory: false,
    defaultChannels: ['in_app'],
    variables: [
      ...PERSON,
      { key: 'classe', label: 'Classe', example: 'LSIO 3' },
      { key: 'changement', label: 'Nature du changement', example: 'séance déplacée' },
      { key: 'seances', label: 'Séances concernées', example: '2' },
    ],
    defaults: {
      in_app: {
        subject: 'Emploi du temps modifié : {{classe}}',
        body: '{{changement}} ({{seances}} séance(s)).',
      },
      email: {
        subject: '{{etablissement}} — emploi du temps modifié',
        body: 'Bonjour {{prenom}},\n\nL’emploi du temps de {{classe}} a changé : {{changement}} ({{seances}} séance(s)).',
      },
      sms: { body: '{{etablissement}} : emploi du temps {{classe}} modifié ({{changement}}).' },
      whatsapp: {
        body: 'Bonjour {{prenom}}, l’emploi du temps de {{classe}} a changé : {{changement}}.',
      },
    },
  },
  'documents.request_ready': {
    label: 'Document disponible',
    description: 'Un document demandé (attestation, certificat…) est prêt.',
    audience: 'L’étudiant',
    group: 'scolarite',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'document', label: 'Document', example: 'Certificat de scolarité' },
    ],
    defaults: {
      in_app: { subject: 'Document disponible', body: '{{document}} est prêt.' },
      email: {
        subject: '{{etablissement}} — document disponible',
        body: 'Bonjour {{prenom}},\n\nVotre document « {{document}} » est prêt.',
      },
      sms: { body: '{{etablissement}} : votre document {{document}} est prêt.' },
      whatsapp: { body: 'Bonjour {{prenom}}, votre document {{document}} est prêt.' },
    },
  },
  'documents.issued': {
    label: 'Document officiel émis',
    description:
      'L’établissement délivre un relevé de notes, une attestation de réussite ou un diplôme à l’étudiant.',
    audience: 'L’étudiant',
    group: 'scolarite',
    mandatory: false,
    defaultChannels: ['in_app', 'email'],
    variables: [
      ...PERSON,
      ...STUDENT,
      { key: 'document', label: 'Document', example: 'Attestation de réussite' },
      { key: 'numero', label: 'Numéro', example: 'AA2526SIO_A001' },
    ],
    defaults: {
      in_app: {
        subject: 'Nouveau document : {{document}}',
        body: 'Votre document « {{document}} » est disponible dans votre espace (Documents).',
      },
      email: {
        subject: '{{etablissement}} — {{document}} disponible',
        body: 'Bonjour {{prenom}},\n\nVotre document « {{document}} » (n° {{numero}}) est disponible dans votre espace étudiant, rubrique Documents.',
      },
      sms: {
        body: '{{etablissement}} : votre document {{document}} est disponible dans votre espace.',
      },
      whatsapp: {
        body: 'Bonjour {{prenom}}, votre document {{document}} est disponible dans votre espace étudiant.',
      },
    },
  },
  'communication.announcement': {
    label: 'Annonce',
    description: 'Annonce publiée par l’établissement (le texte est celui de l’annonce).',
    audience: 'Les destinataires choisis à la publication',
    group: 'communication',
    mandatory: false,
    defaultChannels: ['in_app', 'email', 'sms', 'whatsapp'],
    variables: [
      ...PERSON,
      { key: 'titre', label: 'Titre de l’annonce', example: 'Fermeture exceptionnelle' },
      { key: 'contenu', label: 'Texte de l’annonce', example: 'L’établissement sera fermé lundi.' },
      { key: 'auteur', label: 'Auteur', example: 'Awa Diop' },
    ],
    defaults: {
      in_app: { subject: '{{titre}}', body: '{{contenu}}' },
      email: {
        subject: '{{etablissement}} — {{titre}}',
        body: 'Bonjour {{prenom}},\n\n{{contenu}}\n\n{{auteur}}',
      },
      sms: { body: '{{etablissement}} : {{titre}}. {{contenu}}' },
      whatsapp: { body: '{{titre}} : {{contenu}}' },
    },
  },
  'communication.message': {
    label: 'Nouveau message',
    description: 'Un message est reçu dans la messagerie interne.',
    audience: 'Les participants de la conversation',
    group: 'communication',
    mandatory: false,
    defaultChannels: ['in_app'],
    variables: [
      ...PERSON,
      { key: 'expediteur', label: 'Expéditeur', example: 'Awa Diop' },
      { key: 'sujet', label: 'Sujet de la conversation', example: 'Stage de fin d’études' },
      { key: 'extrait', label: 'Début du message', example: 'Bonjour, …' },
    ],
    defaults: {
      in_app: { subject: 'Message de {{expediteur}}', body: '{{sujet}} — {{extrait}}' },
      email: {
        subject: '{{etablissement}} — message de {{expediteur}}',
        body: 'Bonjour {{prenom}},\n\n{{expediteur}} vous a écrit : « {{extrait}} » ({{sujet}}).',
      },
      sms: { body: '{{etablissement}} : nouveau message de {{expediteur}} ({{sujet}}).' },
      whatsapp: { body: 'Bonjour {{prenom}}, nouveau message de {{expediteur}} : {{sujet}}.' },
    },
  },
} as const satisfies Record<string, CommunicationEventDef>;

export type CommunicationEventKey = keyof typeof COMMUNICATION_EVENTS;
export const COMMUNICATION_EVENT_KEYS = Object.keys(
  COMMUNICATION_EVENTS,
) as CommunicationEventKey[];
export const isCommunicationEvent = (key: string): key is CommunicationEventKey =>
  key in COMMUNICATION_EVENTS;

export const COMMUNICATION_GROUP_LABELS: Record<CommunicationEventDef['group'], string> = {
  admissions: 'Admissions',
  scolarite: 'Scolarité',
  finances: 'Finances',
  pedagogie: 'Pédagogie',
  communication: 'Communication',
  personnel: 'Personnel',
  logistique: 'Logistique',
  anciens: 'Anciens étudiants',
};

// ─── Modèles ───────────────────────────────────────────────────────────────────

export const notificationTemplateSchema = z.object({
  subject: optionalText(200),
  body: required(4000),
  active: z.boolean().default(true),
});
export type NotificationTemplateInput = z.infer<typeof notificationTemplateSchema>;

export const templatePreviewSchema = z.object({
  subject: optionalText(200),
  body: z.string().max(4000).default(''),
});
export type TemplatePreviewInput = z.infer<typeof templatePreviewSchema>;

export interface NotificationTemplateDto {
  eventKey: CommunicationEventKey;
  channel: NotificationChannelKey;
  subject: string | null;
  body: string;
  active: boolean;
  /** Personnalisé par l'établissement (sinon : modèle par défaut). */
  customized: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface CommunicationEventDto {
  key: CommunicationEventKey;
  label: string;
  description: string;
  audience: string;
  group: CommunicationEventDef['group'];
  mandatory: boolean;
  variables: TemplateVariable[];
  templates: NotificationTemplateDto[];
}

export interface TemplatePreviewDto {
  subject: string | null;
  body: string;
  /** Variables citées qui n'existent pas pour cet événement. */
  unknown: string[];
}

// ─── Réglages ──────────────────────────────────────────────────────────────────

export const communicationSettingsSchema = z.object({
  signature: optionalText(1000),
  includeLogo: z.boolean().default(true),
});
export type CommunicationSettingsInput = z.infer<typeof communicationSettingsSchema>;

export interface CommunicationSettingsDto {
  signature: string | null;
  includeLogo: boolean;
  channels: ChannelStatusDto[];
}

// ─── Préférences ───────────────────────────────────────────────────────────────

export const preferencesSchema = z.object({
  preferences: z
    .array(
      z.object({
        eventKey: z.string().refine(isCommunicationEvent, 'Événement inconnu.'),
        channel: z.enum(NOTIFICATION_CHANNELS),
        enabled: z.boolean(),
      }),
    )
    .max(200),
});
export type PreferencesInput = z.infer<typeof preferencesSchema>;

export interface PreferenceRowDto {
  eventKey: CommunicationEventKey;
  label: string;
  description: string;
  group: CommunicationEventDef['group'];
  mandatory: boolean;
  /** Canaux proposés pour cet événement (actifs dans l'établissement et disponibles). */
  channels: { channel: NotificationChannelKey; enabled: boolean }[];
}

// ─── Journal des envois ────────────────────────────────────────────────────────

export const DELIVERY_STATUSES = ['pending', 'sent', 'failed', 'skipped'] as const;
export type DeliveryStatusKey = (typeof DELIVERY_STATUSES)[number];
export const DELIVERY_STATUS_LABELS: Record<DeliveryStatusKey, string> = {
  pending: 'En attente',
  sent: 'Envoyé',
  failed: 'Échec',
  skipped: 'Non envoyé',
};

export const deliveryListQuerySchema = listQuerySchema.extend({
  status: z.enum(DELIVERY_STATUSES).optional(),
  channel: z.enum(EXTERNAL_CHANNELS).optional(),
  eventKey: z.string().max(80).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type DeliveryListQuery = z.infer<typeof deliveryListQuerySchema>;

export interface DeliveryDto {
  id: string;
  eventKey: string;
  eventLabel: string;
  channel: ExternalChannel;
  recipientName: string | null;
  address: string;
  subject: string | null;
  body: string;
  status: DeliveryStatusKey;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

// ─── Annonces ──────────────────────────────────────────────────────────────────

export const ANNOUNCEMENT_SCOPES = ['institution', 'campus', 'program', 'class'] as const;
export type AnnouncementScopeKey = (typeof ANNOUNCEMENT_SCOPES)[number];
export const ANNOUNCEMENT_SCOPE_LABELS: Record<AnnouncementScopeKey, string> = {
  institution: 'Tout l’établissement',
  campus: 'Un campus',
  program: 'Une formation',
  class: 'Une classe',
};
export const ANNOUNCEMENT_AUDIENCES = [
  'everyone',
  'students',
  'guardians',
  'teachers',
  'staff',
] as const;
export type AnnouncementAudienceKey = (typeof ANNOUNCEMENT_AUDIENCES)[number];
export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<AnnouncementAudienceKey, string> = {
  everyone: 'Tout le monde',
  students: 'Étudiants',
  guardians: 'Parents et tuteurs',
  teachers: 'Enseignants',
  staff: 'Personnel administratif',
};

export const announcementSchema = z
  .object({
    title: required(160),
    body: required(5000),
    scope: z.enum(ANNOUNCEMENT_SCOPES),
    scopeId: uuidSchema.nullish(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES),
    /** Canaux en plus de la notification interne. */
    channels: z.array(z.enum(EXTERNAL_CHANNELS)).max(3).default([]),
  })
  .refine((a) => (a.scope === 'institution') === !a.scopeId, {
    message: 'Choisissez le campus, la formation ou la classe visé.',
    path: ['scopeId'],
  });
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export const announcementListQuerySchema = listQuerySchema.extend({
  scope: z.enum(ANNOUNCEMENT_SCOPES).optional(),
  withdrawn: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type AnnouncementListQuery = z.infer<typeof announcementListQuerySchema>;

export const withdrawAnnouncementSchema = z.object({ reason: required(500) });
export type WithdrawAnnouncementInput = z.infer<typeof withdrawAnnouncementSchema>;

export interface AnnouncementDto {
  id: string;
  title: string;
  body: string;
  scope: AnnouncementScopeKey;
  scopeId: string | null;
  scopeName: string | null;
  audience: AnnouncementAudienceKey;
  channels: ExternalChannel[];
  recipientCount: number;
  publishedAt: string;
  author: string | null;
  withdrawn: boolean;
  withdrawReason: string | null;
  /** Lecture de l'annonce par l'utilisateur connecté (null s'il n'en est pas destinataire). */
  readAt: string | null;
  can: { withdraw: boolean };
}

export interface AnnouncementTargetsDto {
  /** Droit complet : toutes les portées ; sinon seulement ses classes. */
  full: boolean;
  campuses: { id: string; name: string }[];
  programs: { id: string; name: string }[];
  classes: { id: string; name: string }[];
}

// ─── Messagerie ────────────────────────────────────────────────────────────────

export const conversationSchema = z.object({
  subject: required(160),
  participantIds: z
    .array(uuidSchema)
    .min(1, 'Choisissez au moins un destinataire.')
    .max(20, '20 destinataires au maximum.'),
  body: required(5000),
});
export type ConversationInput = z.infer<typeof conversationSchema>;

export const messageSchema = z.object({ body: required(5000) });
export type MessageInput = z.infer<typeof messageSchema>;

export const contactQuerySchema = z.object({ q: z.string().trim().max(80).default('') });
export type ContactQuery = z.infer<typeof contactQuerySchema>;

export interface ContactDto {
  userId: string;
  name: string;
  /** Rôle ou qualité affichée (Enseignant, Étudiant · LSIO 3, Scolarité…). */
  detail: string;
}

export interface ConversationDto {
  id: string;
  subject: string;
  participants: { userId: string; name: string }[];
  lastMessageAt: string;
  lastMessage: { senderName: string; excerpt: string } | null;
  unread: number;
}

export interface ConversationDetail extends ConversationDto {
  messages: { id: string; senderId: string; senderName: string; body: string; createdAt: string }[];
}

export interface CommunicationSummaryDto {
  unreadMessages: number;
  unreadAnnouncements: number;
}

// ─── Bandeau du site public (D-92) ───────────────────────────────────────────

/** Lien d'une annonce : chemin du site (« /admission »), adresse https, téléphone ou e-mail. */
const siteLinkSchema = z
  .string()
  .trim()
  .max(300)
  .regex(
    /^(\/[^\s]*|https:\/\/[^\s]+|tel:\+?[0-9 ]{6,20}|mailto:[^\s@]+@[^\s@]+)$/,
    'Lien invalide : chemin du site (/admission), adresse https://…, tel:+221… ou mailto:…',
  );

export const siteAnnouncementSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, 'Le texte est obligatoire.')
      .max(160, 'Le bandeau affiche 160 caractères au plus.'),
    /** Version anglaise facultative, affichée quand le visiteur choisit EN. */
    textEn: z
      .string()
      .trim()
      .max(160, 'Le bandeau affiche 160 caractères au plus.')
      .nullable()
      .optional(),
    href: siteLinkSchema.nullable().optional(),
    startsOn: isoDateSchema.nullable().optional(),
    endsOn: isoDateSchema.nullable().optional(),
    position: z.number().int().min(0).max(9999).optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => !v.startsOn || !v.endsOn || v.endsOn >= v.startsOn, {
    path: ['endsOn'],
    message: 'La fin doit suivre le début.',
  });
export type SiteAnnouncementInput = z.infer<typeof siteAnnouncementSchema>;

export interface SiteAnnouncementDto {
  id: string;
  text: string;
  textEn: string | null;
  href: string | null;
  startsOn: string | null;
  endsOn: string | null;
  position: number;
  active: boolean;
  /** Affichée sur le site aujourd'hui (active et dans sa période). */
  visibleToday: boolean;
  updatedAt: string;
}

/** Ce que le site public reçoit : seulement le texte et le lien des annonces visibles aujourd'hui. */
export interface PublicSiteAnnouncementDto {
  text: string;
  /** Version anglaise, null si l'établissement ne l'a pas écrite. */
  textEn: string | null;
  href: string | null;
}

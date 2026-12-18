import type { PermissionCode } from '@educore/permissions';

/**
 * Centre d'aide (page « Aide » et bouton « ? » de la barre du haut).
 * Contenu éditorial statique : le mode d'emploi de l'application, sans aucune donnée de l'établissement.
 * Dans les textes, **gras** met un mot en évidence.
 */
export type HelpBlock =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'steps'; items: string[] }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: [string, string]; rows: Array<[string, string]> }
  | { kind: 'faq'; question: string; answer: string };

export interface HelpSection {
  id: string;
  title: string;
  /** Résumé d'une ligne, affiché dans le sommaire. */
  summary: string;
  /** Section affichée si l'utilisateur a au moins une de ces permissions (absent : tout membre). */
  any?: PermissionCode[];
  /** Débuts d'adresse des écrans dont le bouton « ? » ouvre cette section. */
  routes: string[];
  blocks: HelpBlock[];
}

const p = (text: string): HelpBlock => ({ kind: 'p', text });
const h = (text: string): HelpBlock => ({ kind: 'h', text });
const steps = (...items: string[]): HelpBlock => ({ kind: 'steps', items });
const list = (...items: string[]): HelpBlock => ({ kind: 'list', items });
const faq = (question: string, answer: string): HelpBlock => ({ kind: 'faq', question, answer });

export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'connexion',
    title: 'Se connecter',
    summary: 'Adresse, mot de passe, code reçu par e-mail, mot de passe oublié.',
    routes: ['/mon-compte'],
    blocks: [
      p(
        'EDUCORE s’utilise depuis un navigateur (Chrome, Edge ou Firefox), sans rien installer. Chaque membre du personnel a son propre compte, reçu par invitation e-mail : un compte ne se partage pas, car chaque action est enregistrée au nom de la personne connectée.',
      ),
      steps(
        'Saisissez votre **adresse e-mail** et votre **mot de passe**, puis cliquez sur **Se connecter**.',
        'Un **code de connexion** vous est envoyé par e-mail. Recopiez-le dans le champ « Code reçu par e-mail ».',
        'Pas de code reçu ? Vérifiez les courriers indésirables, puis cliquez sur **Renvoyer le code** (disponible après une minute).',
      ),
      p(
        'Mot de passe perdu : cliquez sur **Mot de passe oublié ?** sur la page de connexion ; un lien de réinitialisation arrive par e-mail. Dans **Mon espace › Mon compte**, chacun peut changer son mot de passe et voir les appareils connectés à son compte.',
      ),
    ],
  },
  {
    id: 'reperes',
    title: 'Se repérer dans l’application',
    summary: 'Le menu, la barre du haut et le tableau de bord.',
    routes: ['/'],
    blocks: [
      p(
        'L’écran se compose d’un menu à gauche, d’une barre en haut et de la page de travail au centre. Chaque personne ne voit que les menus correspondant à son rôle.',
      ),
      {
        kind: 'table',
        head: ['Groupe du menu', 'Principales entrées'],
        rows: [
          ['Pilotage', 'Tableau de bord, Rapports'],
          ['Administration', 'Établissement, Utilisateurs, Rôles et permissions, Journal d’audit'],
          [
            'Scolarité',
            'Filières et classes, Étudiants, Admissions, Relevés et diplômes, Documents',
          ],
          [
            'Pédagogie',
            'Enseignants, Emplois du temps, Présences, Notes, Délibérations, Stages, Bibliothèque numérique',
          ],
          ['Finances', 'Facturation et paiements'],
          ['Ressources humaines', 'Personnel, Congés, Rémunérations'],
          ['Communication', 'Annonces, messagerie, modèles de messages'],
          ['Mon espace', 'Mes congés, Signaler un incident, Mon compte, Aide'],
        ],
      },
      h('La barre du haut'),
      list(
        'Le **sélecteur de campus** filtre par défaut les listes de classes et d’étudiants (« Tous les campus » pour tout voir).',
        'Le **sélecteur d’année académique** choisit l’année sur laquelle vous travaillez.',
        'La **recherche** (raccourci Ctrl+K) trouve un écran, un étudiant ou une classe.',
        'La **cloche** affiche vos notifications ; le bouton **?** ouvre l’aide de l’écran où vous êtes.',
      ),
      h('L’assistant'),
      p(
        'La bulle violette en bas à droite ouvre l’**assistant EDUCORE**. Choisissez un sujet, ou écrivez votre question (par exemple « comment émettre une attestation ? ») : il répond avec les étapes de ce guide et propose les questions voisines.',
      ),
      h('Le tableau de bord'),
      p(
        'Il s’affiche à la connexion. Ses chiffres sont lus en direct : étudiants inscrits, étudiants formés (diplômés), répartition par campus, résultats et finances. Le bouton **Personnaliser** permet de choisir et d’ordonner les indicateurs ; ce choix est propre à chaque utilisateur.',
      ),
    ],
  },
  {
    id: 'etablissement',
    title: 'Paramétrer l’établissement',
    summary: 'Campus, années, signataires, numérotation et modèles de documents.',
    any: [
      'institution.settings.read',
      'institution.settings.update',
      'institution.signatory.manage',
      'institution.numbering.manage',
      'documents.template.manage',
    ],
    routes: ['/etablissement', '/documents/modeles'],
    blocks: [
      p(
        'Ce paramétrage se fait une fois, par la direction, dans **Administration › Établissement**. Il alimente tous les documents officiels.',
      ),
      {
        kind: 'table',
        head: ['Onglet', 'Ce qu’on y règle'],
        rows: [
          ['Paramètres', 'Nom officiel, sigle, ville, logo, couleurs, références d’agrément'],
          ['Campus et départements', 'Les campus et leurs départements'],
          ['Bâtiments et salles', 'Les salles utilisées par les emplois du temps'],
          ['Années académiques', 'Les années (par exemple 2026-2027) et leurs semestres'],
          ['Signataires', 'Les personnes qui signent les documents'],
          ['Numérotation', 'Format des matricules, factures, reçus et documents'],
          ['Modules', 'Activer ou masquer un module (les données sont conservées)'],
        ],
      },
      h('Ajouter le signataire des relevés et attestations'),
      steps(
        'Ouvrez **Établissement › Signataires**, puis **Ajouter**.',
        'Renseignez le **Nom complet**, la **Fonction** (par exemple « Le Directeur de la Formation Universitaire (DFU) ») et la **Qualité** (par exemple « Professeur titulaire de santé publique »).',
        'Déposez l’image de la **Signature** et celle du **Cachet** : un scan ou une photo nette, sur fond blanc de préférence.',
        'Cochez **Actif** pour que ce signataire soit proposé sur les nouveaux documents.',
      ),
      p(
        'Un document déjà émis garde le signataire de son émission. Pour y faire apparaître une nouvelle signature, il faut l’annuler puis le rééditer (voir « Relevés, attestations et diplômes »).',
      ),
      h('Vérifier les modèles de documents'),
      p(
        'Dans **Scolarité › Documents › Modèles**, chaque modèle (relevé de notes, attestation de réussite, diplôme, certificat de scolarité, carte d’étudiant) a un bouton **Aperçu** : il produit un PDF d’exemple avec le logo, le signataire et les réglages actuels, sans rien enregistrer. Le bouton **Personnaliser** permet d’ajuster un texte du modèle.',
      ),
    ],
  },
  {
    id: 'structure',
    title: 'Filières et classes',
    summary: 'Créer ou importer les filières, ajouter les classes, voir les étudiants.',
    any: ['academics.structure.read'],
    routes: ['/academique'],
    blocks: [
      p(
        'Tout se trouve dans **Scolarité › Filières et classes** : chaque filière y est affichée avec ses niveaux, ses classes et ses étudiants. Cliquez sur un nom pour le changer, puis sur Entrée.',
      ),
      steps(
        '**Nouvelle filière** : écrivez le nom et choisissez le type. Licence : 3 ans et 6 bulletins ; formation de 10 mois : un seul bulletin. Les niveaux et les classes sont créés tout seuls.',
        '**Importer des filières** : téléchargez le modèle Excel, remplissez une ligne par filière, déposez le fichier, vérifiez puis enregistrez.',
        '**Classe** : ce bouton, à droite de chaque niveau, ajoute une classe pour l’année choisie en haut de la page.',
        '**Importer des étudiants** : choisissez l’année et la classe, puis déposez la liste Excel.',
        '**Changer le type** : une filière enregistrée en 2 ans alors qu’elle dure 10 mois ? Choisissez le bon type, ses bulletins suivent.',
        '**Désactiver** : une filière que vous n’ouvrez pas encore (un master, par exemple) n’est plus proposée. Rien n’est perdu : elle se restaure en bas de la page.',
      ),
      p(
        'Sur chaque carte de filière, le bouton **Programme des cours** ouvre la maquette de l’année (semestres, UE, matières, coefficients, crédits) ; s’il n’existe pas encore, **Créer le programme des cours** le crée. Sans lui, pas de notes, de délibération ni de bulletin. Les autres onglets servent aux réglages détaillés : **Matières**, **Règles de calcul** et **Diplômes et niveaux** (spécialités, habilitation recopiée sur l’attestation de réussite).',
      ),
      p(
        'Le **simulateur** de l’onglet Règles de calcul permet de saisir des notes fictives sur une maquette : il affiche les moyennes, les crédits, la décision et l’explication pas à pas, sans rien enregistrer.',
      ),
    ],
  },
  {
    id: 'admissions',
    title: 'Admissions et dossiers étudiants',
    summary: 'Candidatures en ligne, décision, inscription, fiche étudiant, carte.',
    any: ['admissions.application.read', 'admissions.campaign.read', 'students.student.read'],
    routes: ['/admissions', '/etudiants', '/documents/cartes'],
    blocks: [
      p(
        'Un candidat dépose son dossier en ligne ; la scolarité l’étudie, décide, puis l’inscrit en un clic. Il devient alors étudiant, avec un matricule.',
      ),
      h('Côté candidat'),
      p(
        'Depuis le site de l’institut, le bouton **Candidater** ouvre l’espace candidat. Le candidat crée un compte, confirme son e-mail, puis remplit son dossier en cinq étapes : formation, identité, parcours, pièces justificatives, récapitulatif. Une campagne sans date de clôture reste ouverte toute l’année.',
      ),
      h('Côté scolarité (Scolarité › Admissions)'),
      steps(
        '**Campagnes** : créez la campagne de l’année, ses formations, les frais de dossier en FCFA et les conditions.',
        '**Candidatures** : ouvrez un dossier, vérifiez chaque pièce (« conforme » ou « à remplacer » avec un message), confirmez le paiement des frais.',
        'Si besoin, envoyez une **convocation** (date, heure, lieu) et faites évaluer le dossier par la commission.',
        'Enregistrez la **décision**, puis produisez la lettre d’admission ou de refus en PDF.',
        'Cliquez sur **Inscrire l’étudiant** : le dossier devient un dossier étudiant et les pièces validées sont reprises.',
      ),
      h('Le dossier étudiant (Scolarité › Étudiants)'),
      p(
        'La liste se filtre par année, formation, niveau, classe et statut, et s’exporte en Excel ou en PDF. **Nouvel étudiant** crée un dossier sans passer par les admissions ; l’écran signale les dossiers qui se ressemblent pour éviter les doublons.',
      ),
      list(
        '**Identité** et photo.',
        '**Inscriptions** : inscription, réinscription, changement de classe, annulation avec motif.',
        '**Pièces** : documents déposés, validés ou refusés.',
        '**Tuteurs** : parents ou responsables, avec leurs droits de consultation.',
        '**Historique** de chaque changement, avec son auteur et son motif.',
      ),
      p(
        'La **réinscription en masse** fait passer toute une classe à l’année suivante. La **carte d’étudiant** (format A6, avec photo et QR code) se génère dans **Scolarité › Documents › Cartes**, pour un étudiant ou pour une classe entière.',
      ),
    ],
  },
  {
    id: 'notes',
    title: 'Notes et délibérations',
    summary: 'Saisie, validation, corrections, jury, validation officielle, publication.',
    any: ['grades.grade.read', 'grades.grade.enter', 'deliberations.deliberation.read'],
    routes: ['/notes', '/deliberations', '/enseignant'],
    blocks: [
      p(
        'Les enseignants saisissent les notes, la direction les valide, puis le jury délibère. Une fois la délibération validée officiellement, les résultats sont verrouillés et les relevés peuvent être émis.',
      ),
      h('Saisir les notes (Pédagogie › Notes)'),
      steps(
        '**Responsables d’UE** : pour chaque classe, la direction désigne l’enseignant responsable de chaque UE. C’est lui qui crée et saisit l’examen de l’UE (ES).',
        '**Nouvelle évaluation** : l’enseignant choisit la classe, la matière (ou l’UE) et la composante (EF ou ES), avec la date et le barème.',
        '**Saisie** : la grille fonctionne comme un tableur ; Entrée passe à la ligne suivante et l’enregistrement est automatique. ABS signifie absent (compte 0), DISP dispensé (ne compte pas). La grille peut aussi être remplie depuis un fichier Excel.',
        '**Validation** : après validation, les notes sont verrouillées. Une erreur se corrige par une **demande de correction**, approuvée ou refusée par la direction ; l’ancienne note, la nouvelle, l’auteur et le motif sont conservés.',
      ),
      h('Délibérer (Pédagogie › Délibérations)'),
      p(
        'Les délibérations sont rangées par **année**, puis par **niveau** et par **formation** ; chaque carte correspond à un semestre ou à l’année entière.',
      ),
      steps(
        '**Vérification** : l’écran signale les évaluations non validées et les matières sans note.',
        '**Saisie close**, puis **moyennes calculées** : moyennes de matière, d’UE et de semestre, crédits, rangs, décision et mention proposées, cas limites.',
        '**Résultats préparés** : renseignez la date de réunion et le président du jury.',
        '**Réunion du jury** : un clic sur un étudiant permet de modifier la décision, la mention ou d’ajouter des points de jury. S’écarter de la proposition exige un motif.',
        '**Validation officielle** : les résultats sont verrouillés.',
        '**Publication** : les étudiants voient leur résultat et téléchargent leur relevé depuis leur espace.',
      ),
      p(
        'Une **réouverture** reste possible à titre exceptionnel, sur décision du directeur général et avec un motif ; les documents déjà émis sont alors annulés. Après validation, la délibération produit le procès-verbal numéroté, la liste des admis et celle des non-admis.',
      ),
    ],
  },
  {
    id: 'import',
    title: 'Importer une promotion passée',
    summary: 'Le classeur Excel d’une promotion diplômée, analysé puis enregistré.',
    any: ['deliberations.history.import'],
    routes: ['/deliberations/import'],
    blocks: [
      p(
        'Le classeur Excel des relevés d’une promotion déjà diplômée s’importe en deux temps : une analyse qui n’enregistre rien, puis l’enregistrement. L’import sert à l’archive : aucun e-mail n’est envoyé aux anciens étudiants et aucune facture n’est créée. La formation doit d’abord exister dans la Structure académique, avec sa règle de calcul.',
      ),
      h('Analyser le fichier'),
      steps(
        'Ouvrez **Pédagogie › Délibérations**, puis **Importer une promotion**.',
        'Déposez le classeur, choisissez la **formation** et la **règle de calcul**, puis cliquez sur **Analyser le fichier**.',
        'Vérifiez la **correspondance des colonnes** proposée ; elle est mémorisée pour les prochains fichiers.',
        'Lisez le résultat : la **maquette déduite des notes**, les **anomalies du fichier** (par exemple une note de 23/20) et les **écarts entre le fichier et le recalcul d’EDUCORE**.',
      ),
      h('Enregistrer la promotion'),
      steps(
        'Dans la carte **Enregistrer la promotion**, indiquez le **président du jury** et, pour chaque année du cursus, l’année académique, le niveau, le code et le nom de la classe.',
        'Confirmez. EDUCORE crée les classes, la maquette, les étudiants (avec le matricule du fichier), les notes verrouillées et les délibérations validées de chaque semestre et de chaque année.',
        'L’enregistrement peut être relancé sans créer de doublon.',
      ),
      p(
        'La promotion apparaît ensuite dans **Relevés et diplômes**, comme une promotion saisie dans EDUCORE. Une note erronée du fichier se corrige par une demande de correction.',
      ),
    ],
  },
  {
    id: 'documents',
    title: 'Relevés, attestations et diplômes',
    summary: 'Par étudiant ou par promotion ; numéro, QR code, duplicata et réédition.',
    any: ['deliberations.deliberation.read', 'documents.document.read'],
    routes: ['/releves', '/documents'],
    blocks: [
      p(
        'Les documents officiels se trouvent dans **Scolarité › Relevés et diplômes** : on y cherche un étudiant ou on ouvre une promotion. Un document n’est émis qu’à partir d’une délibération validée officiellement.',
      ),
      h('Pour un étudiant'),
      steps(
        'Tapez le nom ou le matricule de l’étudiant dans la recherche en haut de la page.',
        'Sa fiche de résultats s’ouvre : une ligne par semestre et par année, avec la moyenne, les crédits et la décision.',
        'Cliquez sur une ligne de semestre pour afficher **toutes ses notes** (UE, matières, EF, ES, rattrapage). Cet affichage n’émet aucun document.',
        'Le bouton **Relevé** d’une ligne produit le relevé de notes de ce semestre en PDF.',
        'Le lien **Attestation et diplôme** ouvre la promotion de l’étudiant pour émettre ces documents.',
      ),
      h('Pour une promotion'),
      steps(
        'Choisissez l’**année académique** : toutes les formations s’affichent, rangées par niveau.',
        'Cliquez sur la formation. Trois onglets apparaissent : **Relevés de notes** (un bouton par semestre, et la classe entière en un seul PDF), **Attestations de réussite** (les admis de la dernière année, classés par moyenne de cursus) et **Diplômes** (au dernier niveau de la formation).',
        'Pour les attestations et les diplômes, cochez les étudiants, vérifiez le préfixe des numéros (par exemple AA2425LSIO-I_A001 pour les attestations, AA2425LSIO-I_D001 pour les diplômes), puis lancez l’émission. Les documents sortent par lots de 25, un PDF par lot.',
      ),
      p(
        'Le bouton **Classeur de la promotion** produit le fichier Excel de la promotion, présenté comme le classeur habituel de l’école.',
      ),
      h('Numéro, QR code et réédition'),
      list(
        'Chaque document émis reçoit un **numéro unique** et un **QR code** : scanné avec un téléphone, il ouvre une page publique qui confirme l’authenticité du document.',
        'Un document émis est **figé** : le télécharger à nouveau redonne exactement le même PDF (duplicata conforme).',
        'Pour corriger un document (nouveau signataire, note corrigée), **annulez-le** avec un motif dans **Scolarité › Documents** ; le clic suivant émet un nouveau document. L’ancien reste au registre, marqué annulé.',
        'Une attestation déjà émise garde son numéro ; un numéro déjà attribué est refusé.',
      ),
    ],
  },
  {
    id: 'calcul',
    title: 'Comment les notes sont calculées',
    summary: 'EF 40 %, ES 60 %, rattrapage, crédits, décisions et mentions.',
    any: ['grades.grade.read', 'deliberations.deliberation.read', 'academics.structure.read'],
    routes: ['/academique/regles'],
    blocks: [
      p(
        'EDUCORE applique la règle enregistrée dans **Filières et classes › Règles de calcul**. Elle est la même pour tous les étudiants d’une formation et toute modification est versée à l’historique. Voici la règle en vigueur à IUP-Santé : notes sur 20, deux décimales, sans arrondi.',
      ),
      h('La note d’une UE'),
      list(
        'L’**EF** : une note par matière (élément constitutif), qui compte pour **40 %**.',
        'L’**ES** : une note unique pour l’UE, qui compte pour **60 %**.',
        'Note de l’UE = 0,40 × moyenne des EF + 0,60 × ES. La moyenne des EF tient compte des coefficients ; une note manquante compte pour zéro.',
        'Exemple : moyenne des EF 12, ES 9, soit 0,40 × 12 + 0,60 × 9 = **10,20** : l’UE est validée.',
      ),
      h('Validation de l’UE et rattrapage'),
      list(
        'Une UE est **validée** si sa note atteint 10/20 ; ses crédits sont alors acquis définitivement.',
        'À l’intérieur d’une UE, les matières se compensent entre elles.',
        'Une UE non validée passe au **rattrapage**. La note de rattrapage **remplace** celle de la 1re session, même plus basse, et elle est **plafonnée à 10**.',
      ),
      h('Le semestre et l’année'),
      list(
        'La **moyenne du semestre** est la moyenne des UE pondérée par leurs coefficients. Les UE ne se compensent pas : un semestre n’est validé que si toutes ses UE le sont.',
        'La **moyenne de l’année** est la moyenne simple des deux semestres.',
        '**Décision de l’année** : admis si tous les crédits sont acquis ; **passage conditionnel** si au moins 70 % des crédits de l’année sont acquis (42 sur 60) ; sinon redoublement.',
        'En dernière année du cursus, pas de passage conditionnel : un étudiant qui n’a pas tous ses crédits va au rattrapage ou redouble.',
      ),
      h('Mentions et moyenne de cursus'),
      {
        kind: 'table',
        head: ['Moyenne', 'Mention'],
        rows: [
          ['de 10 à moins de 12', 'Passable'],
          ['de 12 à moins de 14', 'Assez bien'],
          ['de 14 à moins de 16', 'Bien'],
          ['16 et plus', 'Très bien'],
        ],
      },
      p(
        'L’attestation de réussite et le diplôme utilisent la **moyenne de cursus** : la moyenne simple de tous les semestres de la formation (six pour une licence). Pour un semestre redoublé, le plus récent compte ; après un rattrapage, le résultat du rattrapage. Le jury garde la main : il peut ajouter des points de jury ou modifier une décision, avec un motif conservé.',
      ),
    ],
  },
  {
    id: 'modules',
    title: 'Les autres modules',
    summary: 'Enseignants, emplois du temps, présences, finances, communication, RH…',
    routes: [
      '/enseignants',
      '/emplois-du-temps',
      '/presences',
      '/stages',
      '/sante',
      '/bibliotheque',
      '/finances',
      '/communication',
      '/rh',
      '/infrastructures',
      '/anciens',
      '/rapports',
      '/mes-conges',
      '/incidents',
    ],
    blocks: [
      p(
        'Ces modules fonctionnent sur le même principe : une liste filtrable et exportable en Excel, une fiche par élément, des actions confirmées avant d’être enregistrées.',
      ),
      {
        kind: 'table',
        head: ['Module', 'À quoi il sert'],
        rows: [
          [
            'Enseignants',
            'Dossiers des enseignants, affectation aux classes et aux matières, suivi des heures',
          ],
          [
            'Emplois du temps',
            'Planning des cours par classe, enseignant et salle ; les conflits (salle ou enseignant déjà pris) sont signalés',
          ],
          ['Présences', 'Appel en cours, absences et retards, justificatifs'],
          [
            'Stages et rotations hospitalières',
            'Placement des étudiants en stage et dans les services, évaluation des compétences',
          ],
          [
            'Bibliothèque numérique',
            'Ressources pédagogiques consultables en ligne par les étudiants',
          ],
          [
            'Facturation et paiements',
            'Frais de scolarité, factures, encaissements et reçus numérotés, soldes par étudiant, en FCFA',
          ],
          [
            'Communication',
            'Annonces aux étudiants et au personnel, messages par e-mail, modèles de messages',
          ],
          ['Ressources humaines', 'Dossiers du personnel, congés, rémunérations'],
          ['Infrastructures', 'Équipements, signalement et suivi des incidents'],
          ['Anciens étudiants', 'Diplômés, offres d’emploi et de stage'],
          ['Rapports', 'Indicateurs et tableaux de synthèse, export Excel'],
        ],
      },
      p(
        'Les étudiants, les enseignants et les parents ont leur propre espace : l’étudiant y consulte ses notes publiées, télécharge ses relevés, suit ses paiements et ses absences ; l’enseignant y saisit ses notes et fait l’appel. Un paiement n’est jamais supprimé : il s’annule avec un motif.',
      ),
    ],
  },
  {
    id: 'faq',
    title: 'Bonnes pratiques et questions fréquentes',
    summary: 'Les réflexes utiles et les réponses aux questions courantes.',
    routes: [],
    blocks: [
      h('Bonnes pratiques'),
      list(
        'Un compte par personne ; ne communiquez jamais votre mot de passe ni le code reçu par e-mail.',
        'Avant d’émettre les documents d’une promotion, faites un **Aperçu** du modèle et émettez un seul document pour contrôler le rendu.',
        'Renseignez le signataire, sa signature et le cachet **avant** l’émission en série : un document émis ne change plus.',
        'Rattachez chaque classe à son campus, pour que les statistiques par campus soient justes.',
        'Les rôles se règlent dans **Administration › Rôles et permissions** ; le **Journal d’audit** indique qui a fait quoi, et quand.',
      ),
      h('Questions fréquentes'),
      faq(
        'Je ne reçois pas le code de connexion.',
        'Vérifiez les courriers indésirables, attendez une minute, puis cliquez sur **Renvoyer le code**.',
      ),
      faq(
        'Un menu décrit ici n’apparaît pas.',
        'Votre rôle ne donne pas accès à cette fonction, ou le module est désactivé. Adressez-vous à l’administrateur.',
      ),
      faq(
        'Une note validée est fausse.',
        'Demandez une correction depuis la grille de saisie ; la direction l’approuve. Si la délibération est déjà validée, elle doit être rouverte par le directeur général, ce qui annule les documents déjà émis.',
      ),
      faq(
        'Je veux réimprimer un relevé déjà délivré.',
        'Cliquez à nouveau sur le bouton **Relevé** : vous obtenez le même document, avec le même numéro.',
      ),
      faq(
        'Je veux refaire une attestation avec la nouvelle signature.',
        'Annulez l’attestation avec un motif dans **Scolarité › Documents**, puis émettez-la à nouveau.',
      ),
      faq(
        'Comment vérifier qu’un document est authentique ?',
        'Scannez son QR code avec un téléphone : la page affichée confirme le document et indique s’il a été annulé.',
      ),
      faq(
        'Les données d’un module désactivé sont-elles perdues ?',
        'Non. Désactiver un module le masque seulement ; ses données sont conservées.',
      ),
    ],
  },
];

/** Sections que l'utilisateur peut lire (affichage seulement : l'API vérifie chaque accès). */
export function visibleHelp(permissions: readonly string[]): HelpSection[] {
  const set = new Set(permissions);
  return HELP_SECTIONS.filter((s) => !s.any || s.any.some((code) => set.has(code)));
}

/** Section d'aide d'un écran : celle dont un début d'adresse correspond le plus longuement. */
export function helpSectionFor(
  pathname: string,
  sections: readonly HelpSection[] = HELP_SECTIONS,
): HelpSection | undefined {
  let best: { section: HelpSection; length: number } | undefined;
  for (const section of sections) {
    for (const route of section.routes) {
      const matches =
        route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`);
      if (matches && (!best || route.length > best.length))
        best = { section, length: route.length };
    }
  }
  return best?.section;
}

/** Texte brut d'une section, pour la recherche. */
export function helpText(section: HelpSection): string {
  const parts: string[] = [section.title, section.summary];
  for (const block of section.blocks) {
    if (block.kind === 'p' || block.kind === 'h') parts.push(block.text);
    else if (block.kind === 'steps' || block.kind === 'list') parts.push(...block.items);
    else if (block.kind === 'table') parts.push(...block.head, ...block.rows.flat());
    else parts.push(block.question, block.answer);
  }
  return parts.join(' ').replace(/\*\*/g, '');
}

/** Une réponse courte de l'assistant : une partie de rubrique (introduction, sous-titre ou question fréquente). */
export interface HelpChunk {
  key: string;
  section: HelpSection;
  title: string;
  blocks: HelpBlock[];
}

/** Découpe les rubriques en réponses courtes, dans l'ordre du guide. */
export function helpChunks(sections: readonly HelpSection[]): HelpChunk[] {
  const chunks: HelpChunk[] = [];
  for (const section of sections) {
    let current: HelpChunk = { key: section.id, section, title: section.title, blocks: [] };
    const push = () => {
      if (current.blocks.length > 0) chunks.push(current);
    };
    section.blocks.forEach((block, i) => {
      if (block.kind === 'h') {
        push();
        current = { key: `${section.id}-${i}`, section, title: block.text, blocks: [] };
      } else if (block.kind === 'faq') {
        chunks.push({ key: `${section.id}-${i}`, section, title: block.question, blocks: [block] });
      } else {
        current.blocks.push(block);
      }
    });
    push();
  }
  return chunks;
}

/** Minuscules, sans accents ni apostrophes typographiques. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase();
}

const STOP_WORDS = new Set(
  'a au aux avec ce ces comment d de des du en est et faire faut il je j l la le les ma me mes mon ne on ou par pas peut peux pour qu que quel quelle qui sa se ses son sur un une vous veux y'.split(
    ' ',
  ),
);

/** Mots utiles d'une question, au singulier approximatif (« attestations » → « attestation »). */
function keywords(query: string): string[] {
  return normalizeText(query)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));
}

function chunkText(chunk: HelpChunk): string {
  return normalizeText(
    helpText({ ...chunk.section, title: chunk.title, summary: '', blocks: chunk.blocks }),
  );
}

/**
 * Réponses du guide à une question écrite librement : les parties qui contiennent le plus de mots de la question,
 * le titre comptant davantage. Au plus `limit` réponses ; aucune si la question ne recoupe pas le guide.
 */
export function searchHelp(query: string, chunks: readonly HelpChunk[], limit = 3): HelpChunk[] {
  const words = keywords(query);
  if (words.length === 0) return [];
  const needed = Math.max(1, Math.ceil(words.length / 2));
  const scored = chunks
    .map((chunk, order) => {
      const title = normalizeText(chunk.title);
      const text = chunkText(chunk);
      let found = 0;
      let score = 0;
      for (const w of words) {
        const inTitle = title.includes(w);
        const inText = text.includes(w);
        if (inTitle || inText) found += 1;
        score += (inTitle ? 3 : 0) + (inText ? 1 : 0);
      }
      return { chunk, order, found, score };
    })
    .filter((r) => r.found >= needed)
    .sort((a, b) => b.found - a.found || b.score - a.score || a.order - b.order);
  return scored.slice(0, limit).map((r) => r.chunk);
}

# Module 17 — Portails étudiant, enseignant et parent

Référence : PRD Modules 16 (portail étudiant), 17 (enseignant), 18 (parent) ; prompt `docs/prompts/17-portails.md` ;
décisions D-75 à D-78 (`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 17 ») ; permissions :
`PERMISSIONS.md` §3.3 et §3.5.

## 1. Ce que fait le module

Trois espaces pensés d'abord pour le téléphone, installables comme une application (PWA) :

| Portail    | Adresse       | Ouvert si…                            | Rubriques                                                                                                                                                   |
| ---------- | ------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Étudiant   | `/etudiant`   | un dossier étudiant est lié au compte | accueil, emploi du temps, notes et bulletins, finances (paiement en ligne), cours et supports, absences et justificatifs, documents et demandes, mon profil |
| Enseignant | `/enseignant` | un profil enseignant actif est lié    | accueil, emploi du temps, classes (listes PDF/Excel), supports de cours, appel, saisie des notes                                                            |
| Parent     | `/parent`     | au moins un enfant est lié            | accueil (un bloc par enfant), notes, absences, finances, documents — selon les droits du lien                                                               |

Communs à tous : messagerie, annonces, « Mon compte » (écrans du module 16 et du socle), cloche en temps réel.

**Ouvrir l'espace d'un étudiant** (D-105) : fiche de l'étudiant › « Ouvrir l'espace étudiant ». L'étudiant reçoit un
e-mail « Votre espace étudiant » avec un lien pour créer son compte et choisir son mot de passe (7 jours) ; si
l'adresse est déjà celle d'un compte de l'établissement, ce compte est relié tout de suite. La même fenêtre montre
l'invitation en attente (« Renvoyer », « Annuler ») ou le compte relié (« Retirer l'accès »). Enregistrer une adresse
dans le dossier ne crée aucun compte. Pour une promotion entière : liste des étudiants › « Ouvrir les espaces
étudiants » (filtres de la liste, bilan, envoi par lots avec avancement, liste des dossiers sans adresse).

**Documents** (D-106) : l'étudiant demande aussi son relevé de notes ou son attestation de réussite ; il est prévenu
dès qu'un relevé, une attestation ou un diplôme est émis à son nom, et le télécharge dans la rubrique Documents.

**Exercices à rendre** (D-107) : dans « Cours », l'enseignant publie un support ou un exercice (date limite
facultative) ; l'étudiant rend son travail (photo, PDF, Word…), le remplace jusqu'à la date limite et lit le
commentaire de l'enseignant ; l'enseignant ouvre « Rendus » pour voir toute la classe.

**Réclamations sur les notes** (D-108) : sur chaque note validée, l'étudiant clique « Réclamer » et explique le
problème ; l'enseignant de la matière répond depuis sa page Réclamations (non fondée, ou fondée avec la note
corrigée, que la direction des études approuve) ; l'étudiant voit l'état et la réponse sous la note.

**Télécharger l'application** : page publique `/application` du site. Sur Android, le bouton utilise l'invitation
d'installation de Chrome (gardée par `PwaRegister` sans bloquer la proposition native) ; sur iPhone, Apple n'offre
aucune installation par bouton : la page guide pas à pas par le menu Partager de Safari ; ouverte dans le navigateur
intégré de WhatsApp ou Facebook, elle demande d'ouvrir le lien dans Safari ou Chrome ; sur ordinateur, un code QR.

**Redirection après connexion** : un compte sans rôle de personnel (seulement étudiant, enseignant ou parent) arrive
sur son portail ; un membre du personnel garde le back-office, avec les entrées « Mes espaces » s'il est aussi
enseignant ou étudiant, et passe d'un espace à l'autre par le menu du compte.

### Tableaux de bord

- **Étudiant** : « Bonjour {prénom} », formation, niveau, classe et année ; trois prochains cours ; dernières notes
  publiées ; absences (total, non justifiées, retards) ; reste à payer et retard ; dernières notifications ; accès
  rapides (cours, justifier, documents, payer, bulletins, profil).
- **Enseignant** : cours du jour avec l'état de l'appel (un clic ouvre l'appel), évaluations ouvertes à la saisie,
  classes et matières, évaluations et examens à venir, notifications.
- **Parent** : pour chaque enfant, sa classe et seulement les blocs autorisés par le lien (notes, absences,
  finances). Un sélecteur d'enfant apparaît dans les rubriques quand il y en a plusieurs.

Toutes les données viennent de l'API (aucune règle métier dans le navigateur) : séances (module 10), présences (11),
notes (12), résultats et relevés (13), finances et paiement en ligne (14, 15), documents (08), communication (16).

### Droits des liens tuteurs (D-75)

Le parent ne voit les notes et résultats, les présences, les finances d'un enfant que si son lien l'autorise ; sinon
l'API répond `404` et la rubrique affiche « Accès non autorisé ». Cette règle s'applique désormais à toutes les routes
concernées (fiche, listes, paiement en ligne, relances), pas seulement aux notifications.

### Champs modifiables par l'étudiant (PRD §8 règle 13)

« Mon profil » : identité en lecture seule ; adresse, téléphone, e-mail et personne à prévenir modifiables (tout autre
champ est refusé) ; chaque modification est tracée (`students.student.self_updated`, avant/après).

### Confidentialité de l'étudiant majeur (D-76)

Réglage dans **Établissement → Portails** : autoriser l'étudiant majeur à restreindre l'accès de ses tuteurs (activé
par défaut), âge de la majorité (18 ans par défaut). L'étudiant majeur règle, pour chaque parent, l'accès aux notes,
aux absences et aux finances ; l'effet est immédiat et tracé.

### Supports de cours (D-77)

L'enseignant publie un fichier (PDF, image, Word, PowerPoint, Excel ; 25 Mo) pour une classe et une matière de ses
affectations en cours ; les étudiants de la classe le voient et le téléchargent. Retrait par l'auteur ou la direction
(suppression logique, tracée).

### Notifications

Chaque destinataire reçoit le lien de son portail : `/etudiant/finances`, `/parent/notes?enfant=…`,
`/enseignant/emploi-du-temps`, etc. (dans la cloche et le bouton des e-mails).

### Application installable (PWA)

Manifeste (`/manifest.webmanifest`), icônes 192/512 et « maskable », service worker (`/sw.js`, en production) qui
garde les ressources statiques et affiche une page hors ligne ; aucune donnée personnelle n'est mise en cache.

## 2. Données

- `portal_settings` : réglage de confidentialité par établissement.
- `course_materials` : supports de cours (RLS, suppression logique, fichier dans `files`).

## 3. Tests

- Intégration (`apps/api/src/modules/portal/__tests__/portal.integration.spec.ts`, 13 tests) : profil du compte par
  profil, droits par lien (404 sur notes/résultats/finances sans droit), étudiant limité à son dossier, coordonnées
  (champs autorisés, refus, audit), confidentialité (majeur, mineur, lien d'un autre, réglage fermé), supports
  (classe et matière de l'enseignant, formats dont Excel, visibilité, retrait, audit), réglages, isolation A/B.
- Communication : liens des portails dans les notifications.
- e2e (`tests/e2e/specs/portails.spec.ts`, écran de téléphone) : redirection et tableau de bord de l'étudiante,
  coordonnées, publication d'un support par l'enseignant et téléchargement par l'étudiante, parent à deux enfants,
  PWA. Le scénario 6 (bulletin) se joue quand le compte de démonstration a un résultat publié ; il est couvert par
  les tests d'intégration des délibérations (relevé publié téléchargé par l'étudiant, refusé avant publication).

## 4. Comptes de démonstration (seed de développement)

`etudiant@institut-a.test` (Aminata Ndiaye), `parent@institut-a.test` (sa mère, deux enfants),
`prof@institut-a.test` (enseignant), au mot de passe `SEED_DEMO_PASSWORD`.

## 5. Limites connues

- Les écrans de messagerie, d'annonces, de « Mon compte » et le détail d'une facture (paiement en ligne) s'ouvrent dans
  le cadre commun, pas dans celui du portail.
- Pas de notifications push du téléphone (la cloche est en temps réel quand l'application est ouverte).

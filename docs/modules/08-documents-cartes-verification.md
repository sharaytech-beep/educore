# Module 08 — Documents, cartes étudiantes, vérification

Référence : PRD Module 15 (« Gestion documentaire ») et §3.5 (carte étudiant) ; prompt
`docs/prompts/08-documents-cartes-verification.md` ; décisions D-30 à D-33 (`docs/architecture/DECISIONS.md`) ; routes :
`API.md` (« Module 08 ») ; permissions : `PERMISSIONS.md` §3.6.

## 1. Ce que fait le module

Menu **Scolarité → Documents** (`/documents`), quatre onglets selon les droits : Documents émis, Demandes, Cartes,
Modèles. Onglet **Documents émis** dans la fiche de chaque étudiant. Page publique **`/verifier`**.

- **Documents émis** (registre) :
  - chaque document officiel a un numéro unique (séquence « Documents officiels » de l'établissement, `DOC-2026-000001`
    par défaut), ses données figées, l'empreinte SHA-256 de son PDF et un code de vérification ;
  - recherche par numéro, titulaire ou intitulé ; filtres par type et par état (valide, expiré, révoqué) ;
  - ouverture du PDF tel qu'émis : l'empreinte est recontrôlée à chaque lecture ;
  - révocation avec motif obligatoire, définitive ; le motif n'est jamais montré publiquement.
- **Depuis la fiche étudiant** : délivrer un certificat de scolarité, une attestation d'inscription ou une carte
  d'étudiant (motif facultatif). Il faut un étudiant au statut « Actif », inscrit (inscription principale) pour l'année
  en cours. Le document est valable jusqu'à la fin de l'année académique.
- **Demandes** :
  - l'étudiant (depuis son dossier) ou un agent demande un document ; une seule demande en attente par type ;
  - la scolarité délivre (le document est généré et rattaché à la demande) ou refuse avec un motif ;
  - l'auteur peut annuler sa demande tant qu'elle est en attente ;
  - la notification de l'étudiant sera branchée au module 16.
- **Cartes** (D-99) : format A6 (105 × 148 mm), une carte = deux pages (recto, verso) à imprimer en recto verso.
  Choix d'une classe, puis un seul PDF pour toute la classe. Chaque carte est émise une à une (numéro, vérification)
  ; 200 cartes au plus par lot (D-32). L'année est celle de la **classe choisie**, même passée ou importée (inscription
  terminée acceptée) : la carte porte cette année et expire à sa fin. Si l'établissement a déposé ses **fonds de carte** (Paramètres de
  l'établissement : recto et verso vierges), les données sont écrites sur ses pointillés et le verso est imprimé
  tel quel (grille des paiements à tamponner chez IUP-Santé) ; sinon EDUCORE dessine la même disposition.
- **Modèles** : certificat, attestation et carte sont personnalisables (titre, texte HTML à variables, CSS), avec
  aperçu « SPÉCIMEN » sur des données d'exemple et retour au modèle par défaut (D-30). L'en-tête, le logo, la
  signature et le QR sont ajoutés automatiquement.
- **Vérification publique** (`/verifier/<code>`, sans compte) : type, numéro, établissement, dates, état et nom
  partiellement masqué ; rien d'autre (D-31).
- **Lettres d'admission et de refus** (module 06) : désormais émises comme documents officiels numérotés et vérifiables.

## 2. Données

Tables `document_templates`, `generated_documents`, `document_requests` (voir `docs/database/DATABASE.md`). Règles
garanties par PostgreSQL :

- un document émis ne peut être ni supprimé ni modifié ; seule la révocation est possible, une seule fois, avec motif ;
- empreinte au format SHA-256 ; 1 à 10 exemplaires par demande ;
- RLS sur les trois tables ; la page publique ne lit hors établissement que l'identifiant de l'établissement d'un code
  (fonction `educore_document_institution`).

## 3. Architecture (D-33)

- `apps/api/src/modules/documents` — moteur, sans dépendance métier :
  - `DocumentsService` (contrat public) : `register`, `generate` (PDF non enregistré), `issue` (document officiel),
    `preview`, `cardSheet`, `table` ;
  - `template-language.ts` : `{{variable}}` échappée, `{{#if}}…{{else}}…{{/if}}`, contrôle des variables ;
  - `DocumentTemplatesService`, `DocumentRegistryService` (liste, fichier, révocation, vérification publique) ;
  - routes `/document-templates` et `/public/verify/:code`.
- `apps/api/src/modules/student-documents` — documents des étudiants : modèles par défaut, émission depuis la fiche,
  cartes, demandes, registre limité à la portée (contrat `StudentsService.visibleIds()` du module 07).

## 4. Tests

- Unitaires : langage des modèles (3).
- Intégration (19, PostgreSQL + Chromium) : numéro, validité, empreinte stable sur deux téléchargements, données figées ;
  numéros et codes distincts et au bon format ; refus pour un étudiant non actif ; registre filtré ; page publique sans
  aucune donnée confidentielle (liste exacte des champs, nom masqué) ; même `404` pour un code inconnu ou mal formé ;
  limite de débit (`429` au 31e appel) ; révocation motivée, affichée comme révoquée, sans le motif ; la base refuse la
  suppression et la modification ; modèle personnalisé (variable inconnue refusée, version, aperçu, utilisation,
  retour au défaut) ; demandes (pour soi seulement, pas de doublon, validation par la scolarité seulement, refus motivé,
  annulation par l'auteur) ; l'étudiant ne voit que ses documents ; carte unitaire et planche d'une classe ; isolation
  entre établissements (404) ; refus aux rôles non autorisés (403).
- E2E : délivrance d'un certificat depuis la fiche, puis vérification sur la page publique sans session.

## 5. Reste à faire

- File BullMQ pour les lots quand Redis sera déployé (D-32).
- Notification de l'étudiant quand sa demande est traitée (module 16) ; espace étudiant (module 17).
- Relevés, bulletins, attestations de réussite, reçus : émis par leurs modules (13, 15) avec `DocumentsService.issue`.

# Module 06 — Admissions et candidatures

Référence : PRD §2.3 et §15 (scénario 1) ; prompt `docs/prompts/06-admissions.md` ; décisions D-24 à D-27
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 06 ») ; permissions : `PERMISSIONS.md` §3.

## 1. Ce que fait le module

**Espace candidat public** : `/candidater/<établissement>` (ex. `/candidater/institut-a`), sans menu du back-office.

- Campagnes ouvertes : formations, dates, frais et conditions d'admission.
- Création de compte (un compte EDUCORE sans rôle, D-25) ou connexion ; un rappel s'affiche tant que l'adresse e-mail
  n'est pas confirmée.
- Dossier en 5 étapes enregistrées une à une : formation, identité, parcours, pièces justificatives, récapitulatif.
- Dépôt : il faut une adresse confirmée, les champs obligatoires remplis et chaque pièce obligatoire fournie. Le dossier
  reçoit alors son numéro (`CAND-AAAA-00001`, numérotation paramétrable) et attend le paiement des frais s'il y en a.
- Suivi : statut, historique des messages de l'établissement, accusé de réception en PDF, retrait du dossier.

**Back-office** : menu **Scolarité → Admissions** (`/admissions`), trois onglets.

- **Candidatures** :
  - liste filtrée par campagne, statut ou « mes dossiers à évaluer », triée côté serveur, avec export Excel ;
  - les brouillons restent visibles du seul candidat.
- **Fiche d'un dossier** :
  - identité et parcours ;
  - pièces à ouvrir, puis marquer « conforme » ou « à remplacer » avec un message ;
  - changement de statut selon la machine à états, avec un motif communiqué ou une note interne ;
  - confirmation des frais (référence du reçu) ;
  - évaluateurs et grille d'évaluation confidentielle ;
  - décision proposée puis validée ;
  - lettres PDF : accusé de réception, convocation (date, heure, lieu), admission, refus ;
  - **inscription de l'étudiant**.
- **Campagnes** :
  - année, dates, frais en FCFA, présentation, conditions et grille d'évaluation de la commission ;
  - **admissions en continu** : une campagne sans date de clôture reste ouverte toute l'année (demandé par
    IUP-Santé, qui reçoit des candidatures à tout moment) ;
  - formations ouvertes, avec le niveau d'entrée et le nombre de places ;
  - publication, clôture et archivage ;
  - dossiers par statut ;
  - liste des admis en PDF.
- **Pièces exigées** : pour toutes les formations ou pour une seule, avec les formats acceptés (PDF, JPEG, PNG, WebP),
  la taille maximale et le caractère obligatoire.

La recherche Ctrl+K trouve les candidatures (nom, e-mail, numéro). Le tableau de bord affiche les dossiers à étudier et
les décisions à valider. Le candidat reçoit un e-mail à chaque étape visible de son dossier.

## 2. Machine à états

```
brouillon ──dépôt──▶ soumise ─────────────▶ en cours d'étude ⇄ dossier incomplet
     └──dépôt (frais > 0)──▶ en attente de paiement ──frais confirmés──▶ soumise
en cours d'étude ⇄ présélectionnée
en cours d'étude / présélectionnée / liste d'attente ──décision validée──▶ acceptée | refusée | liste d'attente
acceptée ──inscription──▶ (dossier converti)
tout statut ouvert ──▶ annulée (par l'établissement ou retrait du candidat)
```

Les changements manuels autorisés sont listés dans `MANUAL_TRANSITIONS` (`packages/validation/src/admissions.ts`).
Une décision ne s'applique qu'après validation par une personne qui a `admissions.decision.validate` (CLAUDE.md §5.10).
Un dossier incomplet redevient modifiable par le candidat ; à son nouvel envoi, il revient « en cours d'étude ».

## 3. Règles et où elles sont garanties

| Règle                                                         | Garantie                                                                                                       |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Un seul dossier actif par candidat et par campagne            | Index unique partiel `applications_one_active_per_campaign` ; « commencer » reprend le dossier existant        |
| Campagne close : ni nouveau dossier ni dépôt                  | `ApplicantService` → `409 CAMPAIGN_CLOSED` (dates en jours de Dakar)                                           |
| Champs et pièces obligatoires au dépôt                        | `400 MISSING_FIELDS` (détail par champ), `409 MISSING_DOCUMENTS` (liste des pièces)                            |
| E-mail confirmé avant le dépôt                                | `403 EMAIL_NOT_VERIFIED`                                                                                       |
| Format réel et taille des pièces                              | `StorageService.saveDocument` (signature du fichier, pas l'extension) → `415`, `413`, `422 FILE_INFECTED`      |
| Changements de statut selon la machine à états                | `ApplicationsService.changeStatus` → `409 INVALID_TRANSITION` ; mise à jour conditionnelle (pas de croisement) |
| Évaluations jamais visibles du candidat                       | DTO candidat sans évaluations ni notes internes ; évaluations servies avec `admissions.application.review`     |
| Notes de la grille dans le barème                             | `saveMyReview` → `400` par critère ; évaluation rendue verrouillée (`409 REVIEW_SUBMITTED`)                    |
| Décision validée par une personne habilitée                   | Route `…/decision/validate` sous `admissions.decision.validate` ; historique des décisions conservé            |
| Conversion une seule fois                                     | `markConverted` conditionnel + `alreadyConverted` ; index unique `applications_student_unique`                 |
| Événement publié si et seulement si la conversion est validée | `admission.accepted` écrit dans la même transaction (outbox, D-24)                                             |
| Historique non modifiable                                     | Trigger `educore_append_only` sur `application_status_history`                                                 |
| Isolation entre établissements                                | `institution_id` + RLS ; autre établissement → `404`                                                           |

## 4. Événement émis

`admission.accepted` (charge `AdmissionAcceptedPayload`) : identité, parcours, formation, niveau d'entrée, année et
pièces du dossier. Consommé par le module 07 (création de l'étudiant, du matricule et de la première inscription,
puis lien `applications.student_id`).

## 5. Tests

- `apps/api/src/modules/admissions/__tests__/admissions.integration.spec.ts` (18 tests, PostgreSQL) :
  - campagnes et pièces, création de compte sans révéler les adresses existantes, campagne close ;
  - dossier unique, pièces obligatoires et format, dépôt avec numéro, e-mail non confirmé, frais ;
  - machine à états et dossier incomplet ;
  - confidentialité des évaluations et barème, décision proposée puis validée ;
  - conversion idempotente et contenu de l'événement ;
  - isolation (404), refus (403), export Excel, lettres PDF, retrait.
- `tests/e2e/specs/admissions.spec.ts` : un candidat remplit et dépose son dossier dans le navigateur, puis la scolarité
  le retrouve.

## 6. Données de démonstration (`pnpm db:seed`)

Pour chaque institut de démonstration, le seed crée :

- une campagne « Admissions <année> — Licence 1 », publiée et ouverte pendant 90 jours ;
- les pièces CNI, relevé du baccalauréat et photo ;
- le compte candidat `candidat@institut-a.test` (ou `candidat@institut-b.test`), avec le mot de passe de démonstration.

Les frais sont de 10 000 FCFA pour l'Institut A et nuls pour l'Institut B.

## 7. Reste à faire / limites

- Paiement en ligne des frais (Wave, Orange Money) : prévu avec le module 15. Aujourd'hui, la caisse ou la scolarité
  confirme le paiement avec une référence.
- Analyse antivirus : le point d'extension `FILE_SCANNER` existe, aucun service n'est encore branché.
- Les e-mails partent par SMTP (Mailpit en développement) : sans serveur de mail, l'action réussit et l'échec est
  journalisé.

# Module 13 — Délibérations, bulletins, relevés

Référence : PRD §8.5 et §10.13 ; prompt `docs/prompts/13-deliberations-bulletins.md` ; décisions D-52 à D-57
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 13 ») ; permissions : `PERMISSIONS.md` §3.10.

## 1. Ce que fait le module

Menu **Pédagogie → Délibérations** (`/deliberations`).

### Examen d'UE (dans les Notes, D-52)

- Une règle de calcul peut noter une composante par UE (ex. IUP-Santé : EF par élément constitutif 40 %, ES par UE
  60 %, 2e session par UE). Préréglage « LMD — examen d'UE ».
- **Notes → Responsables d'UE** : la direction désigne, par classe, l'enseignant responsable de chaque UE parmi ceux
  qui y interviennent. Lui seul crée et saisit l'examen de l'UE (« Nouvelle évaluation » → Porte sur → UE).

### Délibération (`/deliberations/:id`)

1. **Saisie** et **vérification** : contrôle des notes (évaluations non validées, matières ou UE sans note).
2. **Saisie close** : refusée tant qu'une évaluation de la période n'est pas validée.
3. **Moyennes calculées** par le moteur avec la règle de la formation : moyennes de matière, d'UE, de période (ou
   d'année), crédits, rangs, statistiques de la classe, décision et mention proposées, cas limites. Recalcul possible.
4. **Résultats préparés** : date de réunion et président du jury exigés (jury modifiable jusqu'à la réunion).
5. **Réunion du jury** : tableau classe × UE ; un clic sur un étudiant pour la décision, la mention, les points de
   jury, l'appréciation et l'observation. Motif obligatoire pour s'écarter de la proposition ; historique.
6. **Décisions** arrêtées (aucun étudiant « en attente »), puis **validation officielle** : résultats verrouillés.
7. **Publication** : les étudiants voient leur résultat et téléchargent leur relevé (« Mes notes »).
8. **Réouverture** exceptionnelle (DG) : motif, retour à la réunion du jury, documents émis révoqués.

Documents (après validation) : relevé de chaque étudiant ou de toute la classe en un PDF, attestation de réussite
(délibération annuelle, admis), procès-verbal numéroté, listes des admis et des non-admis.
« Refaire » (D-103, permission `documents.document.revoke`) révoque avec un motif les relevés, attestations ou
diplômes déjà émis de la délibération ; réimprimés, ils reprennent leur numéro.

### Réglages (`/deliberations/reglages`)

- Modèle de relevé (D-53) : détail par UE avec EF/ES et sessions (IUP-Santé), moyennes, coefficients et rangs
  (EC2LT), bulletin par bloc avec résultats de la classe et récapitulatif annuel (ESMT). Chaque modèle se personnalise
  dans **Documents → Modèles** (texte, logo, colonnes) pour reproduire le document de l'école à l'identique.
- Mentions et seuils, marge des cas limites, session de rattrapage organisée ou non, appréciations du conseil.

## 2. Données

| Table                         | Rôle                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `unit_responsibles`           | Responsable d'UE par classe (`UNIQUE (class_id, teaching_unit_id)`)                       |
| `unit_marks`                  | Notes d'UE calculées (composantes d'UE, rattrapage, règle et version), jamais supprimées  |
| `deliberation_settings`       | Réglages par établissement (mentions, marge, rattrapage, appréciations, modèle de relevé) |
| `deliberations`               | Délibération : classe, période ou année, session, étape, jury, règle figée, statistiques  |
| `deliberation_jury_members`   | Membres du jury (président, membres, secrétaire)                                          |
| `deliberation_results`        | Résultat par étudiant : moyenne, crédits, rang, proposition, décision, détail figé        |
| `deliberation_result_changes` | Historique des décisions du jury (avant, après, motif, auteur), ajout seul                |
| `deliberation_transitions`    | Historique des étapes (de, vers, motif, auteur), ajout seul                               |

Garde-fous en base : une seule délibération vivante par classe, période et session (index partiel) ; un résultat
verrouillé n'est ni modifié ni supprimé (déclencheur), sauf ses liens vers les documents et pendant une réouverture ;
motif obligatoire quand la décision s'écarte de la proposition ; RLS sur toutes les tables.

## 3. Permissions

`deliberations.deliberation.read` (DG, DE, scolarité, enseignant sur ses classes), `.manage` (étapes jusqu'aux
décisions, documents), `deliberations.decision.validate`, `deliberations.results.publish`,
`deliberations.deliberation.reopen` (DG). L'étudiant et le parent lisent leurs résultats publiés avec
`grades.grade.read`.

## 4. Événements émis

`deliberations.validated`, `results.published` (avec la liste des étudiants, pour les notifications du module 16),
`deliberations.reopened`.

## 5. Tests

- Règles (`deliberation-rules.spec.ts`) : propositions, mentions, cas limites, rangs, points de jury.
- Moteur (`unit-components.test.ts`) : EF 40 % + ES 60 %, rattrapage d'UE, ES manquante.
- Intégration (`deliberations.integration.spec.ts`, PostgreSQL) : étapes et contrôles, calcul conforme aux notes,
  jury et motif, verrou API et base, relevé conforme, impression de classe, PV, publication et espace étudiant,
  réouverture et révocation, isolation entre établissements, refus par permission.
- e2e : création, contrôle des notes, étapes et suppression ; réglages.

## 6. Démonstration (développement)

`pnpm demo:iup` (seed fait, API et site lancés) crée par l'API une Licence en sciences infirmières et obstétricales
(3e année, S5 et S6, 8 UE), la règle « examen d'UE » d'IUP-Santé, une classe de 8 étudiants, les notes saisies par
l'enseignant et validées, puis les délibérations S5, S6 et annuelle publiées. Les relevés, attestations et PV se
téléchargent depuis Délibérations. Le script ne fait rien si la formation LSIO existe déjà.

## 7. Reste à faire

- Format du numéro de l'attestation d'IUP-Santé (question 13) ; règle de la moyenne de bloc de l'ESMT (question 14).
- Notifications de publication (module 16) ; portail étudiant (module 17).

# Module 12 — Évaluations et notes

Référence : PRD §10.12 ; prompt `docs/prompts/12-evaluations-notes.md` ; décisions D-47 à D-51
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 12 ») ; permissions : `PERMISSIONS.md` §3.10.

## 1. Ce que fait le module

Menu **Pédagogie → Notes** (`/notes`).

### Évaluations (enseignant, direction)

- Liste des évaluations filtrable (classe, matière, statut, « mes évaluations »). Une évaluation est créée pour une
  classe et une matière affectées, rattachée à une **composante** de la règle de calcul (module 04), avec un type
  (devoir, interrogation, TP, examen…), une date, un barème et un coefficient.
- Statuts : brouillon → saisie ouverte → saisie close → validée (D-47).

### Saisie (`/notes/evaluation/:id`)

- Grille de type tableur : Entrée et flèches pour passer d'une ligne à l'autre, sauvegarde automatique, ABS
  (absent, compte 0) et DISP (dispensé, ne compte pas) distincts de 0, niveaux (A, B…) pour les barèmes par niveaux.
- Import et export Excel (modèle avec matricules). Statistiques de l'évaluation (moyenne, min, max, saisies).
- Seul l'enseignant affecté saisit (D-51). Après validation, les notes sont verrouillées en base ; une correction
  se demande depuis la grille.
- Moyennes de matière de la classe (moteur de calcul, règle et version affichées).

### Corrections (`/notes/corrections`)

- Demandes en attente, approuvées, refusées ; approbation ou refus motivé par la direction, jamais par l'auteur.

### Sessions d'examen (`/notes/examens`)

- Sessions normale ou rattrapage ; épreuves (créneau, salle, surveillants), candidats générés depuis les classes,
  exclusion motivée, feuilles d'émargement et convocations en PDF (D-49).

### Barèmes (`/notes/baremes`) et fiche étudiant

- Barèmes numériques ou par niveaux (D-48), gérés par la direction.
- Fiche étudiant, onglet **Notes** : évaluations validées et moyennes de matière ; l'étudiant voit les siennes.

## 2. Données

Les migrations `20261218090000_grades` et `20261218090100_grades_clear` créent neuf tables avec `institution_id` et
la RLS : `grade_scales`, `assessments`, `grades`, `grade_corrections`, `exam_sessions`, `exam_papers`,
`exam_supervisors`, `exam_candidates`, `subject_averages`.

Garanties de la base : coefficient positif ; note présente seulement pour l'état « noté » ; évaluation validée ⇔
date de validation ; une note verrouillée ne change que par une correction approuvée (déclencheur
`educore_grade_lock_guard`) et ne se supprime jamais ; correction figée une fois examinée ; aucune suppression de
correction, de moyenne ou de candidat ; exclusion avec motif.

## 3. Architecture

- `@educore/shared` (grading) : `toRuleScale` (conversion de barème), `componentMarks` (moyenne pondérée des
  évaluations d'une composante, rattrapage à part), `subjectAverage` (moteur `computeResults` du module 04).
- `GradesService` : barèmes, évaluations, grille, saisie, validation, corrections, recalcul des moyennes, vue
  étudiant. `ExamsService` : sessions, épreuves, candidats, PDF. `GradesImport` : Excel.
- Contrats utilisés : `AssignmentsService` et `TeachersAccess` (module 09), `StudentsService` (module 07),
  `StructureService` et règles de calcul (module 04), `DocumentsService` (module 08).
- Événements : `grades.assessment_validated`, `grades.correction_approved`, `grades.averages_computed`.
- Seed : barèmes /20, /10, /100, %, A à E, acquis / non acquis ; aucune note pré-saisie.

## 4. Tests

- `packages/shared/src/grading/components.test.ts` : conversion, composantes, rattrapage, moyenne de matière.
- `__tests__/grades.integration.spec.ts` (11) : barèmes ; création réservée à l'enseignant affecté ; saisie et
  contrôles ; import Excel ; validation et verrou en base ; moyenne 12, correction approuvée → 14,4, nouvelle
  version de règle → 14,5 ; auto-approbation refusée ; vue étudiant (validées seulement) ; session d'examen avec
  PDF ; isolation A/B (`404`) ; refus `403`.
- e2e `tests/e2e/specs/notes.spec.ts` : création, saisie, validation ; le parcours des écrans couvre les quatre pages.

## 5. Reste à faire

- Exclusion des candidats non à jour de paiement (modules 14-15).
- Contrôle des salles d'examen contre l'emploi du temps (module 10).
- Moyennes d'UE, de période et d'année, crédits, décisions, bulletins : module 13.
- Notifications (module 16) : évaluation validée, correction examinée.

# Module 09 — Enseignants et affectations

Référence : PRD §4.6 (affectation pédagogique) et §8 règle 11 ; prompt `docs/prompts/09-enseignants.md` ; décisions
D-34 à D-37 (`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 09 ») ; permissions : `PERMISSIONS.md` §3.7.

## 1. Ce que fait le module

Menu **Pédagogie → Enseignants** (`/enseignants`), quatre onglets selon les droits : Enseignants, Affectations, Heures,
Vacations. Un enseignant connecté voit les mêmes écrans, limités à ses propres données.

- **Enseignants** : permanents et vacataires ; titre, spécialités, diplôme, expérience, département, matricule
  enseignant ; lien facultatif vers un compte utilisateur (D-34) ; archivage sans perte d'historique.
- **Fiche enseignant** :
  - _Profil_ : informations et pièces (diplômes, CV, pièce d'identité, contrat signé), servies par l'API après contrôle ;
  - _Contrats_ : CDI, CDD ou vacation, dates sans chevauchement, taux horaire en FCFA, service annuel dû ;
  - _Disponibilités_ : créneaux hebdomadaires (modifiables par l'enseignant lui-même) et indisponibilités ponctuelles ;
  - _Affectations et bilan_ : heures prévues, faites (validées), restantes, en attente, complémentaires ;
  - _Heures_ : déclarations de l'enseignant et leur état.
- **Affectations** : enseignant × matière × classe (donc année) × type (CM, TD, TP…), volume prévu (proposé depuis la
  matière). Terminer une affectation retire l'accès à la classe, sans rien effacer.
- **Heures** : l'enseignant déclare ses heures faites (date passée, durée) ; la direction des études valide ou rejette
  en lot (motif obligatoire pour un rejet). Une heure validée est verrouillée (D-36).
- **Vacations** : la direction des études calcule puis valide l'état d'un enseignant sur une période (aperçu détaillé
  par contrat, avertissements) ; la comptabilité constate le paiement avec une référence ; annulation motivée (D-35).

## 2. Données

`teachers`, `teacher_documents`, `teacher_contracts`, `teacher_availability`, `teacher_unavailabilities`,
`teaching_assignments`, `teaching_hours`, `teacher_vacations` (migration `20261214090000_teachers`), toutes avec
`institution_id` et RLS. Garanties de la base : contrats sans chevauchement (exclusion GiST), une affectation en cours
par combinaison, heures validées non modifiables ni supprimables, états de vacation au montant figé et jamais supprimés.

## 3. Architecture

- `TeachersAccess` : policy `teacherCanAccess(classId, subjectId?)`, `assignedClassIds()`, `restriction(permission)` ;
  utilisée par `StudentsScope` (module 07) pour la lecture des dossiers par les enseignants ; réutilisable par les
  modules 11, 12 et 17.
- `TeachersService` (profils, pièces, contrats, disponibilités ; `availabilityOf` pour le module 10).
- `AssignmentsService` (affectations, bilan, heures ; `recordSessionHours` pour les séances faites du module 10).
- `VacationsService` + `vacation-calculator.ts` (calcul pur, testé unitairement).
- Événements : `teachers.assignment.changed`, `teachers.vacation.validated|paid|cancelled`.
- Seed de développement : 3 enseignants par établissement de démonstration, dont `prof@institut-a.test` (rôle
  Enseignant, mot de passe de démonstration) affecté en GL-L1-A.

## 4. Tests

- `__tests__/vacation-calculator.spec.ts` (7) : vacataire, arrondi, heures hors période ou déjà payées, service annuel
  des permanents, heures sans contrat ou sans taux, changement de taux, volumes et heures complémentaires.
- `__tests__/teachers.integration.spec.ts` (19) : profils et liens de compte, policy (profil, affectations, dossiers
  étudiants, déclaration), contrats (taux obligatoire, décimales refusées, chevauchement), disponibilités, fin
  d'affectation, validation verrouillée par la base, bilan, vacations (calcul, unicité, annulation, paiement, montant
  figé), isolation entre établissements (`404`) et refus (`403`).
- e2e `tests/e2e/specs/enseignants.spec.ts` : déclaration par l'enseignant, déclaration et validation par la direction,
  état de vacation ; les écrans `/enseignants*` sont dans le passage global.

## 5. Reste à faire

- Heures issues des séances faites (module 10) et contrôle des disponibilités dans les conflits.
- Lien avec la finance (module 14) sur les événements de vacation ; notification de l'enseignant (module 16).
- Portail enseignant (module 17) : « Mes cours », appel, notes.
- À confirmer avec IUP-Santé (D-35) : un taux par type d'enseignement ? service dû des permanents ?

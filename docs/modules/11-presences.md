# Module 11 — Présences et absences

Référence : PRD §10.11 ; prompt `docs/prompts/11-presences.md` ; décisions D-43 à D-45
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 11 ») ; permissions : `PERMISSIONS.md` §3.9.

## 1. Ce que fait le module

Menu **Pédagogie → Présences** (`/presences`).

### Appel (enseignant)

- **Mes cours du jour** : les séances de l'emploi du temps (module 10) de l'enseignant, avec l'état de l'appel
  (à faire, fait, verrouillé). On peut changer de jour.
- **Liste d'appel** (`/presences/seance/:id`) : photos des étudiants, boutons Présent / Absent / Retard (minutes de
  retard), tout le monde présent par défaut. Pensée pour le téléphone : gros boutons, bouton d'enregistrement collé
  en bas de l'écran.
- **Pointage QR** : l'enseignant projette un QR qui change toutes les 30 secondes ; les étudiants le scannent
  (`/pointer`) et apparaissent présents ou en retard (D-44).
- Ouverture 30 minutes avant la séance, modification libre jusqu'au verrouillage (48 h après la fin par défaut).

### Surveillance et corrections (direction, scolarité)

- **Surveillance** (`/presences/surveillance`) : toutes les séances d'un jour, filtrables par classe, avec saisie de
  l'appel (D-43).
- **Correction** après verrouillage : nouveau statut et motif obligatoires ; historique des corrections par étudiant.

### Justificatifs

- `/presences/justificatifs` : liste filtrable (en attente, acceptés, refusés). L'étudiant ou le parent dépose
  (période, motif, pièce) ; la scolarité ou la direction accepte ou refuse avec commentaire (D-45).

### Statistiques, règles, fiche étudiant

- `/presences/statistiques` : taux par classe, matière ou étudiant sur une période, export Excel.
- `/presences/regles` : délai de verrouillage, tolérance de retard du QR, seuils par défaut et par formation.
- Fiche étudiant, onglet **Absences** : totaux, alertes, historique des séances et justificatifs. L'étudiant voit la
  même chose sur son espace.

## 2. Données

La migration `20261216090000_attendance` crée huit tables, toutes avec `institution_id` et la RLS :

- `attendance_settings` (une ligne par établissement) ;
- `attendance_sessions` (un appel par séance du module 10, heure de verrouillage, secret QR) ;
- `attendance_records` (un statut par étudiant et par appel ; méthode manuelle, QR ou surveillance) ;
- `attendance_corrections` (ajout seul) ;
- `attendance_qr_scans` (un pointage par étudiant et par appel) ;
- `absence_justifications` ;
- `attendance_thresholds` (un jeu par défaut, un par formation au plus) ;
- `attendance_alerts` (une par étudiant, année et type).

Garanties de la base : minutes de retard (1 à 600) seulement pour un retard ; justificatif de 92 jours au plus ;
examen complet (auteur, date, commentaire si refus) ; seuils positifs ; aucune suppression d'appel, de statut, de
justificatif ou d'alerte ; corrections en ajout seul ; justificatif examiné figé.

## 3. Architecture

- `attendance-rules.ts` : règles pures (jeton QR signé, retard QR, totaux, seuils atteints), testées unitairement.
- `AttendanceService` : réglages, seuils, liste d'appel, appel (enseignant ou surveillance), corrections, QR,
  cours du jour, fiche étudiant, statistiques, évaluation des seuils après chaque appel ou correction.
- `JustificationsService` : dépôt (pièce via `StorageService`), examen et effet sur les appels.
- Contrats utilisés :
  - `SchedulesService.sessionForAttendance` (module 10) ;
  - `StudentsService.classRoster` / `ownStudentIds` / `activeEnrollment` / `assertVisible` (module 07) ;
  - `TeachersAccess` (module 09) ;
  - `StructureService.subjectNames` (module 04).
- Événements : `attendance.taken`, `attendance.threshold_reached`, `attendance.justification_reviewed`.
- Seed : réglages par défaut et seuils d'exemple ; aucun appel pré-saisi.

## 4. Tests

- `__tests__/attendance-rules.spec.ts` (7) : jeton QR (signature, fenêtre précédente, expiration), retard,
  totaux, seuils (taux à partir de 5 séances).
- `__tests__/attendance.integration.spec.ts` (17) :
  - feuille d'appel ; enseignant non affecté refusé (`404`) ;
  - appel enregistré et visible dans le dossier de l'étudiant ; minutes de retard obligatoires ; cours du jour ;
  - seuil atteint : alerte et événement une seule fois ;
  - justificatif accepté : absences excusées et tracées ;
  - correction tracée par la scolarité, refusée à l'enseignant ; verrouillage après le délai ; réglages réservés à
    la direction ;
  - QR : présence, jeton rejoué / falsifié / expiré, étudiant hors classe, QR non écrasé par un « absent », QR
    fermé ;
  - surveillance d'une autre classe ; statistiques et export Excel ;
  - isolation A/B (`404`) ; l'étudiant ne fait pas l'appel (`403`) et ne voit pas la feuille (`404`).
- e2e `tests/e2e/specs/presences.spec.ts` : séance du jour créée par la direction, appel par l'enseignant (un
  absent), état « Appel fait », absence lue par la direction. Le parcours des écrans couvre les cinq pages.

## 5. Reste à faire

- Notifications (module 16) : alerte de seuil, justificatif examiné, absence signalée aux parents.
- Pointage biométrique (interface prévue, D-44).
- Prise en compte des absences dans les notes ou l'assiduité (modules 12 et 13), si le règlement le prévoit.

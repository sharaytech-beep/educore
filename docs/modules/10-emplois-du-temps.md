# Module 10 — Emplois du temps

Référence : PRD §10.10 ; prompt `docs/prompts/10-emplois-du-temps.md` ; décisions D-38 à D-42
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 10 ») ; permissions : `PERMISSIONS.md` §3.8.

## 1. Ce que fait le module

Menu **Pédagogie → Emplois du temps** (`/emplois-du-temps`), trois onglets.

### Calendrier

- **Vues** : semaine, jour ou liste (4 semaines). On navigue avec Précédent, Aujourd'hui et Suivant.
- **Filtres** : classe, filière, enseignant, salle ; on peut afficher les séances annulées.
- **Portée côté serveur** :
  - l'enseignant voit ses séances et celles de ses classes ;
  - l'étudiant et le parent voient la classe ;
  - la direction voit tout.
- **Création** (direction) : une _nouvelle série_ hebdomadaire ou une _séance ponctuelle_. L'écran fait d'abord
  contrôler les conflits par le serveur, puis enregistre :
  - un conflit bloquant est refusé et expliqué ;
  - un avertissement demande un motif, saisi par un titulaire de `schedules.conflict.override` (D-39).
- **Glisser-déposer** : déplacer une séance prévue dans la grille ouvre la fenêtre de modification avec le nouveau
  créneau (arrondi au quart d'heure). Rien n'est enregistré sans le contrôle du serveur et la confirmation.
- **Fiche d'une séance** :
  - modifier ou déplacer : date, heures, salle, remplaçant affecté à la même matière (D-41) ;
  - annuler, avec un motif ;
  - arrêter la série à partir d'une date ;
  - marquer faite : par l'enseignant ou la direction, une fois la séance commencée. Les heures partent « à valider »
    dans le module 09.
- **Exports** : PDF (liste) et iCal de la sélection affichée (D-42).

### Par classe

Les emplois du temps : un par classe et par année, ou par période. On peut les créer, ajouter une série et les
archiver.

### Réservations de salles

Pour un examen, une réunion ou un événement. Une salle réservée refuse les cours sur le créneau, et inversement.
Une réservation s'annule avec un motif.

## 2. Données

La migration `20261215090000_schedules` crée quatre tables, toutes avec `institution_id` et la RLS :

- `schedules` ;
- `schedule_series` ;
- `schedule_sessions` (dates en `timestamptz`, heures murales recalculées dans le fuseau de l'établissement) ;
- `room_bookings`.

Garanties de la base :

- pas deux séances non annulées qui se chevauchent pour une même salle, un même enseignant ou une même classe
  (contraintes d'exclusion GiST) ;
- pas deux réservations qui se chevauchent sur une même salle ;
- séance de 12 h au plus ;
- annulation avec un motif obligatoire ;
- aucune séance supprimée ; une séance faite ou annulée est figée (déclencheur) ;
- un seul emploi du temps par classe et par période (archivé compris).

## 3. Architecture

- `schedule-conflicts.ts` : détection pure des conflits (testée unitairement) et calcul des dates d'une série.
  Les dates sont gérées dans le fuseau de l'établissement, avec `toZoned` et `fromZoned` de `@educore/shared`.
- `SchedulesService` :
  - plan → contexte → contrôle → écriture ;
  - dans la transaction, un nouveau contrôle sous verrous consultatifs, qui ne relit que les séances et réservations
    concurrentes avec le client de la transaction (la RLS l'exige) ;
  - événements `schedule.changed` et `schedule.session_completed`.
- Contrats utilisés :
  - `TeachersAccess` et `TeachersService.availabilityOf` / `nameOf` ;
  - `AssignmentsService.get` / `recordSessionHours` (module 09) ;
  - `StudentsService.classHeadcount` / `ownClassIds` / `classIdsOf` (module 07) ;
  - `DocumentsService.table` (module 08, PDF).
- `RoomBookingsService` : réservations.
- Seed de développement : l'emploi du temps de GL-L1-A pour l'année courante. Chaque affectation du seed a une série
  hebdomadaire, sur autant de semaines que son volume prévu (65 séances).

## 4. Tests

- `packages/shared/src/dates.test.ts` (3) : conversions entre heure murale et instant UTC.
- `__tests__/schedule-conflicts.spec.ts` (13) : chaque type de conflit, chevauchements internes à une série, dates
  d'une série (intervalle, bornes).
- `__tests__/schedules.integration.spec.ts` (18) :
  - création unique d'un emploi du temps ;
  - série matérialisée en heure de Dakar ;
  - affectation d'une autre classe refusée ;
  - conflits de salle, d'enseignant et de classe (contrôle préalable sans écriture, puis `409`) ;
  - capacité forcée avec un motif tracé ;
  - refus par la base sans passer par le service ;
  - déplacement en exception avec un événement ;
  - remplacement ;
  - annulation figée ;
  - séance faite → heures du module 09, une seule fois ;
  - fin de série ;
  - portée étudiant et enseignant ;
  - iCal et PDF ;
  - réservations ;
  - isolation A/B (`404`) ;
  - refus des rôles non autorisés (`403`).
- e2e `tests/e2e/specs/emplois-du-temps.spec.ts` :
  - calendrier du seed ;
  - glisser-déposer ;
  - séance refusée sur un créneau occupé ;
  - avertissement de volume forcé avec un motif ;
  - annulation.
- Le parcours des écrans couvre les trois pages.

## 5. Reste à faire

- Notifications des changements (module 16, à partir de `schedule.changed`).
- ~~Appel des présences depuis une séance~~ : fait au module 11.
- Grille PDF imprimable, si le client la demande (D-42).

# Prompt 10 — Emplois du temps

Référence : PRD Module 06.

## À construire
1. `schedules` (par classe et par période), `schedule_sessions` (séance : affectation enseignant-matière, salle, date/heure de début et de fin, type, récurrence hebdomadaire avec exceptions), `room_bookings`.
2. **Détection des conflits côté serveur** : même salle, même enseignant, même classe sur le même créneau, capacité de la salle < effectif de la classe, enseignant indisponible. Les conflits bloquants empêchent l'enregistrement ; les avertissements peuvent être forcés par une personne habilitée, avec un motif. Utiliser des requêtes de chevauchement d'intervalles indexées (envisager `tstzrange` + contrainte d'exclusion GiST pour les salles).
3. **Vues calendrier** : par classe, étudiant, enseignant, salle et formation. Vues semaine, jour et liste. Glisser-déposer pour déplacer une séance, avec revalidation des conflits.
4. **Modifications** : chaque changement (annulation, déplacement, remplacement d'enseignant) émet `schedule.changed` pour les notifications (module 16).
5. **Séance réalisée** : marquer une séance comme faite, ce qui alimente les heures réalisées du module 09.
6. Exports PDF (emploi du temps de la classe ou de l'enseignant) et iCal.

## Tests
Chaque type de conflit (unitaire et intégration), récurrence avec exceptions, fuseau Africa/Dakar, isolation tenant.

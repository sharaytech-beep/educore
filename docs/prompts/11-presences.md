# Prompt 11 — Présences et absences

Référence : PRD Module 07. **Scénario d'acceptation 4.**

## À construire
1. `attendance_sessions` (liées à une séance d'emploi du temps), `attendance_records` (présent, absent, retard avec minutes, excusé), `absence_justifications` (pièce jointe, statut, validateur).
2. **Appel par l'enseignant** : depuis « Mes cours du jour », liste de la classe avec photos, tous présents par défaut, un clic pour marquer absent ou en retard. Optimisé mobile. Seul l'enseignant affecté peut faire l'appel (policy du module 09). L'appel est verrouillé après un délai configurable ; une correction ultérieure est tracée.
3. **Pointage par QR** : QR dynamique affiché par l'enseignant (rotation toutes les 30 s, jeton signé) et scanné par l'étudiant connecté. Prévoir une interface pour de futurs terminaux biométriques, sans l'implémenter.
4. **Interface surveillant** : saisie pour plusieurs classes.
5. **Justificatifs** : l'étudiant ou le tuteur dépose un justificatif, la scolarité valide ou refuse.
6. **Alertes** : seuils configurables par formation (nombre d'absences, taux, retards). Événement `attendance.threshold_reached`.
7. Onglet « Absences » de la fiche étudiant, statistiques par classe et par matière, export.

## Tests
Accès limité à l'enseignant affecté, verrouillage et correction tracée, jeton QR expiré ou rejoué refusé, calcul des seuils, l'appel apparaît dans le dossier (scénario 4), isolation tenant.

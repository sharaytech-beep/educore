# Prompt 09 — Enseignants et affectations pédagogiques

Référence : PRD Module 05 et §4.6.

## À construire
1. **Profils** (`teachers`) liés à un `user` (compte enseignant) : spécialités, diplômes, expériences, statut (permanent, vacataire), documents (`teacher_documents`), contrats (`teacher_contracts` : type, dates, taux horaire).
2. **Disponibilités** (`teacher_availability`) : créneaux hebdomadaires et indisponibilités ponctuelles.
3. **Affectations** (`teaching_assignments`) : enseignant × matière × classe × année × type (CM/TD/TP) × volume horaire prévu.
4. **Suivi des heures** : prévues, réalisées (alimentées plus tard par les séances d'emploi du temps validées), restantes, supplémentaires.
5. **Vacations** : calcul taux × heures validées, validation des heures par le directeur des études, état de paiement (lié aux finances plus tard via un événement), historique.
6. **Restriction d'accès** (PRD §8 règle 11) : créer dès maintenant la policy `teacherCanAccess(classId, subjectId)`, réutilisée par les modules présences, notes et portail.

## Tests
Policy d'accès enseignant (accès à sa classe uniquement), calcul des vacations, volumes d'heures, isolation tenant.

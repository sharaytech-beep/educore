# Prompt 17 — Portails étudiant, enseignant, parent

Référence : PRD Modules 16, 17 et 18. Responsive, pensé d'abord pour le mobile (beaucoup d'utilisateurs sur smartphone). Prévoir une PWA installable.

## Portail étudiant (`/etudiant`)
Tableau de bord (Bonjour {prénom}, formation, niveau, année, prochains cours, dernières notes publiées, nombre d'absences, situation financière, notifications) et menu du PRD §16 : profil, dossier, inscription, emploi du temps, cours et supports, notes (publiées uniquement), absences et justificatifs, examens et convocations, paiements (avec paiement mobile money si un adaptateur est actif), factures et reçus, documents et demandes, stages, messagerie, paramètres. L'étudiant ne modifie que les champs personnels autorisés (PRD §8 règle 13).

## Portail enseignant (`/enseignant`)
Tableau de bord : classes, matières, cours du jour, prochains examens, notes à saisir, appels à faire. Actions : faire l'appel, saisir les notes, publier des supports de cours (stockage S3, visibilité par classe), consulter les emplois du temps, télécharger les listes de classe, consulter les résultats autorisés.

## Portail parent (`/parent`)
Sélection de l'enfant s'il y en a plusieurs. Résultats, absences, retards, factures, paiements, alertes, documents autorisés, **strictement selon les droits définis par lien** (module 07). Étudiant majeur : réglage de confidentialité qui permet de restreindre l'accès du tuteur, selon les paramètres de l'établissement.

## Tests
Scénario 6 en e2e (bulletin PDF depuis le portail), un étudiant ne voit jamais les données d'un autre (accès par id → 404), un parent limité à ses enfants et à ses droits, un enseignant limité à ses classes, notes non publiées invisibles.

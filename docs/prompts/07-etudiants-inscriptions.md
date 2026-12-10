# Prompt 07 — Étudiants et inscriptions

Référence : PRD Module 03 et §8 (règles 1 à 3). **Scénarios d'acceptation 1 et 2.**

## À construire
1. **Dossier étudiant** (`students`) : un seul dossier principal par établissement (contrainte d'unicité, et détection des doublons sur nom + date de naissance + téléphone/e-mail). Matricule généré par le service de numérotation. Photo, contact d'urgence.
2. **Tuteurs** (`student_guardians`) : un étudiant peut avoir plusieurs tuteurs, et un tuteur plusieurs étudiants. Lien de parenté, droits de consultation (résultats, absences, finances) définis par lien.
3. **Inscriptions** (`student_enrollments`) : obligatoirement rattachées à une année, une formation, un niveau, une classe et un statut administratif. Types : première inscription, réinscription, exceptionnelle, transfert, changement de filière, suspension, réintégration. Une seule inscription active par étudiant et par année (sauf double cursus explicitement autorisé par paramètre).
4. **Statuts** avec historique (`student_status_history`) : actif, en attente, suspendu, abandonné, diplômé, exclu, transféré. Chaque changement a un motif et un auteur.
5. **Réinscription en masse** : à partir des résultats de l'année précédente (pour l'instant manuelle, branchée sur les délibérations au module 13).
6. **Pièces du dossier** (`student_documents`) : téléversement, statut de validation.
7. **Consommer `admission.accepted`** (module 06) pour créer le dossier et la première inscription.
8. **Import Excel/CSV** : fichier modèle téléchargeable, aperçu avant import, validation ligne par ligne avec rapport d'erreurs, détection des doublons, import dans une transaction (tout ou rien, ou ligne par ligne au choix de l'utilisateur). **Export** Excel et PDF des listes.
9. **Interface** : liste filtrable (formation, niveau, classe, statut, année), fiche étudiant à onglets (Identité, Inscriptions, Documents, Tuteurs, Historique ; les onglets Notes, Absences et Finances seront ajoutés par les modules suivants), assistant d'inscription en étapes.
10. Le tableau de bord ajoute les nouveaux inscrits et les effectifs par statut.

## Tests
Unicité du dossier, matricules sans doublon en concurrence, une inscription active par année, conversion depuis une candidature, import avec erreurs, isolation tenant.

# Prompt 03 — Utilisateurs et rôles (administration)

Référence : PRD §3. Le moteur existe depuis le module 01 ; ici on construit l'administration.

## À construire
1. Liste des utilisateurs de l'établissement : recherche, filtres (rôle, statut, campus), pagination serveur, export Excel.
2. Invitation d'un utilisateur par e-mail avec un rôle et une portée. Renvoi et révocation d'invitation.
3. Fiche utilisateur : rôles attribués avec leur portée, sessions actives (avec révocation), historique d'activité, activation et désactivation (jamais de suppression physique).
4. Gestion des rôles : rôles par défaut non supprimables, création de rôles personnalisés (Secrétaire, Bibliothécaire, Surveillant…), matrice de permissions groupées par module, avec cases à cocher.
5. Écran « Journal d'audit » filtrable (utilisateur, action, entité, dates).
6. Profil de l'utilisateur connecté : informations, changement de mot de passe, MFA.

## Règles
- Un utilisateur ne peut pas s'attribuer à lui-même une permission qu'il n'a pas.
- On ne peut pas retirer le dernier Directeur d'un établissement.
- Chaque changement de rôle ou de permission est audité.

## Tests
Escalade de privilèges impossible, protection du dernier administrateur, isolation tenant, révocation de session effective immédiatement.

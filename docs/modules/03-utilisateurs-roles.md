# Module 03 — Utilisateurs et rôles (administration)

Référence : PRD §6.3 et §8 ; prompt `docs/prompts/03-utilisateurs-roles.md` ; règles d'accès : `PERMISSIONS.md`.

## 1. Ce que fait le module

- **Utilisateurs** (`/utilisateurs`) : liste paginée côté serveur (recherche, filtres statut et rôle, tri, export
  Excel), invitation, fiche (identité, rôles avec portée, sessions actives, activité), activation / désactivation,
  révocation d'une session ou de toutes.
- **Invitations** (`/utilisateurs/invitations`) : invitations en attente, renvoi (nouveau lien, l'ancien ne fonctionne
  plus) et annulation.
- **Rôles et permissions** (`/utilisateurs/roles`) : rôles système (non modifiables) et rôles de l'établissement ;
  création depuis un modèle (9 modèles : scolarité, comptabilité, enseignant…) ou par copie d'un rôle ; matrice des
  permissions groupées par module, libellés en français (`permissionLabel`) ; archivage.
- **Journal d'audit** (`/journal-audit`) : filtres par auteur, action, type d'objet et période, actions décrites en
  français (`auditActionLabel`).
- **Recherche Ctrl+K** et tableau de bord : le module déclare la recherche de personnes et l'indicateur
  « Utilisateurs actifs ».

## 2. Règles et où elles sont garanties

| Règle                                                                         | Garantie                                                                                                                           |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Pas d'escalade : on ne donne pas ce qu'on n'a pas, on ne change pas ses rôles | `RolesService.setPermissions`, `UsersService.assignRole` → `403 ROLE_ESCALATION`                                                   |
| Toujours au moins un directeur général actif                                  | Verrou consultatif PostgreSQL par établissement (`lockAdmins`) → `LAST_ADMIN`, testé en parallèle                                  |
| Matrice du directeur général verrouillée                                      | `ROLE_LOCKED` (sinon un établissement pourrait se priver d'administrateur)                                                         |
| Compte partagé entre établissements                                           | Identité non modifiable par un seul établissement (`SHARED_ACCOUNT`) ; fonction `educore_user_membership_count` (SECURITY DEFINER) |
| Désactivation                                                                 | Révoque les sessions de la personne ; jamais de suppression du compte                                                              |
| Nom de rôle unique, sans tenir compte des majuscules                          | Index `roles_name_unique` sur `(institution_id, lower(name))` hors archivés                                                        |
| Isolation                                                                     | Extension Prisma + RLS ; un utilisateur d'un autre établissement → 404                                                             |
| Traçabilité                                                                   | Chaque action (rôle, permissions, statut, session, invitation) écrit dans `audit_logs`                                             |

## 3. Tables

Pas de nouvelle table : `users`, `institution_memberships`, `roles`, `role_permissions`, `user_roles`,
`user_sessions`, `invitations`, `audit_logs` (module 01). Migration `20261211110000_utilisateurs_roles` : fonction de
comptage des appartenances et index d'unicité insensible à la casse.

## 4. Tests

- `catalog.test.ts` : chaque permission a un libellé français.
- `users.integration.spec.ts` (18 tests) : liste, filtres, export, fiche, désactivation et sessions, attribution avec
  portée, escalade, dernier administrateur (y compris deux retraits simultanés), rôles (création, nom en double,
  matrice, verrou du DG, archivage, rôle encore attribué), modèles, invitations (renvoi, annulation), journal filtré, isolation A/B (404), refus 403.
- e2e : `tableau-de-bord.spec.ts` (liste des utilisateurs, fiche d'un rôle).

## 5. Reste à faire

- ~~Portée « classe » des attributions~~ : faite avec le module 04 (classes validées par `StructureService.classExists`, affichées par leur nom).
- ~~Sessions et modification du nom depuis « Mon compte »~~ : faites (`/auth/sessions`, `/auth/profile`, cartes « Mes sessions » et « Modifier »).

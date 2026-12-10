# Prompt 01 — Socle : authentification, multi-tenant, permissions, audit

C'est le module le plus critique : tous les autres en dépendent. Références : PRD §3, §6.3, §10, §8.

## Base de données
Tables : `institutions` (minimale pour l'instant : id, nom, slug, statut, devise, fuseau, langue), `users`, `user_sessions`, `user_institutions`, `roles`, `permissions`, `role_permissions`, `user_roles` (portée : établissement, campus, département, classe), `audit_logs`, `activity_logs`, `password_reset_tokens`, `email_verification_tokens`.

## Multi-tenant
1. Résolution du tenant courant : à partir de la session et de l'établissement actif choisi par l'utilisateur (un utilisateur peut appartenir à plusieurs établissements).
2. `TenantContext` porté par AsyncLocalStorage côté API.
3. Extension Prisma qui ajoute automatiquement `institutionId` en lecture et en écriture sur tous les modèles marqués tenant, et qui lève une erreur si le contexte est absent.
4. RLS PostgreSQL : migration SQL qui active RLS sur les tables tenant, avec une policy basée sur `current_setting('app.current_institution_id')`. Le client Prisma exécute `SET LOCAL` dans chaque transaction. Un rôle PostgreSQL applicatif sans `BYPASSRLS`.
5. Le Super Admin n'a **pas** accès automatiquement aux données d'un établissement (PRD §3.1). Prévoir un « accès exceptionnel » limité dans le temps, motivé et journalisé.

## Authentification
Inscription par invitation uniquement (pas d'inscription publique, sauf pour les candidats, au module 06). Connexion, déconnexion, sessions en base avec cookie httpOnly, expiration et rotation, limitation des tentatives (verrouillage progressif), mot de passe oublié, vérification d'e-mail (via Mailpit en dev), MFA TOTP obligatoire pour les rôles marqués sensibles (Super Admin, Directeur, Comptable), codes de secours.

## Permissions
- `packages/permissions` : catalogue typé de toutes les permissions, rôles par défaut (Super Admin, Directeur général, Directeur des études, Scolarité, Comptable, Enseignant, Étudiant, Parent) et rôles personnalisés.
- Côté API : décorateur `@RequirePermission('module.ressource.action')` et guard central. Vérification de portée (campus, classe, ressource) via des « policies » par module.
- Côté web : hook `useCan()` pour masquer l'UI. Ce n'est **jamais** la seule protection.

## Audit
Service `AuditService.log({ action, entity, entityId, before, after })` utilisé par toutes les opérations sensibles. Le journal n'est consultable que par les personnes qui en ont la permission.

## Interface web
Pages de connexion, de mot de passe oublié, de réinitialisation, de configuration et de saisie MFA, et de choix de l'établissement actif. Middleware Next.js qui protège les routes.

## Seed (dev uniquement)
Un Super Admin créé depuis les variables d'environnement (`SUPER_ADMIN_EMAIL`, mot de passe temporaire à changer à la première connexion), deux établissements de démonstration (« Institut A », « Institut B ») avec un directeur chacun.

## Tests obligatoires
- Un utilisateur de A ne lit, ne modifie et ne supprime aucune ressource de B, même avec un id valide → 404. **Scénario d'acceptation 7.**
- Une requête sans contexte tenant sur un modèle tenant échoue.
- La RLS bloque une requête SQL brute sans `SET LOCAL`.
- Les tentatives répétées entraînent un verrouillage.
- Une session expirée est rejetée.
- Une route sans la permission requise renvoie 403.

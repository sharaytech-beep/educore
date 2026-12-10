# Module 01 — Socle : authentification, établissements, permissions, audit

> Prompt : `docs/prompts/01-socle-auth-tenants-permissions.md`. PRD §3, §6.3, §8, §10. Décisions D-06, D-07.
> État : 🟡 développé et testé sur PostgreSQL ; reste à vérifier sur le serveur (voir « Reste à faire »).

## 1. Ce que fait le module

- **Connexion** par e-mail et mot de passe (argon2id), sessions en base, cookie `httpOnly`.
- **Pas d'inscription publique** : on entre par **invitation** (l'inscription des candidats arrive au module 06).
- **Double authentification (TOTP)** obligatoire pour le Super Admin et les rôles sensibles : Directeur général,
  Directeur des études, Comptable (indicateur `is_sensitive` du rôle, modifiable par établissement). Dix codes de secours.
- **Verrouillage progressif** : 5 échecs consécutifs → 15 min, 10 → 1 h, 15 → 24 h ; limite par adresse IP.
- **Mot de passe oublié** (lien de 30 min, usage unique, ferme toutes les sessions), **changement** (ferme les autres
  sessions), **mot de passe initial à changer**, **vérification de l'adresse e-mail**.
- **Plusieurs établissements par personne** : choix de l'établissement actif après la connexion.
- **Accès exceptionnel du Super Admin** (PRD §3.1) : motivé, 8 h au plus, **lecture seule**, journalisé dans
  l'établissement, signalé par e-mail à sa direction, révocable par elle.
- **Journal d'audit** en ajout seul, consultable avec `audit.log.read` (page « Journal d'audit »).

## 2. Isolation des établissements : trois verrous

| Verrou              | Où                                                           | Ce qu'il garantit                                                                                                                                       |
| ------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Contexte         | `RequestContext` (AsyncLocalStorage), rempli par `AuthGuard` | L'établissement courant vient de la session, et seulement si l'accès est réel (membre actif ou accès exceptionnel en cours)                             |
| 2. Extension Prisma | `packages/database/src/tenant.ts`                            | `institutionId` ajouté à toute lecture et écriture des modèles d'établissement ; refus sans contexte ; refus d'écrire pour un autre établissement       |
| 3. RLS PostgreSQL   | migration `socle_auth_tenants`                               | Politique `institution_id = educore_current_institution()` ; l'API se connecte avec `educore_app`, qui ne possède pas les tables et n'a pas `BYPASSRLS` |

- `TENANT_MODELS` liste les modèles d'établissement ; un test échoue si un modèle avec `institutionId` n'y figure pas.
- Les étapes qui précèdent le choix d'un établissement passent par des fonctions `SECURITY DEFINER` qui ne renvoient que
  le strict nécessaire : `educore_user_memberships`, `educore_user_has_sensitive_role`, `educore_invitation_institution`,
  `educore_active_exceptional_access`.
- Ressource d'un autre établissement : **404**, jamais 403.
- Opération en plusieurs étapes : `PrismaService.tx()` (transaction interactive, variable RLS posée une fois).
- Les repositories passent `institutionId` explicitement à la création (exigé par les types Prisma) ; l'extension vérifie
  qu'il est bien celui de l'établissement courant.

## 3. Tables

`institutions`, `users`, `user_sessions`, `user_institutions`, `invitations`, `password_reset_tokens`,
`email_verification_tokens`, `mfa_recovery_codes`, `login_attempts`, `permissions`, `roles`, `role_permissions`,
`user_roles`, `exceptional_access_grants`, `audit_logs`, `activity_logs`. Détail : `packages/database/prisma/schema.prisma`.

Les jetons (session, liens) ne sont stockés que sous forme d'empreinte SHA-256 ; le secret TOTP est chiffré en AES-256-GCM
(`MFA_ENCRYPTION_KEY`). Les e-mails sont en minuscules (contrainte SQL).

## 4. Permissions

Catalogue : `packages/permissions/src/permissions.generated.ts`, transcrit de la matrice de `PERMISSIONS.md` ; un test
garantit que les deux restent identiques. Synchronisé en base au démarrage de l'API. Rôles par défaut copiés dans chaque
établissement (`provisionDefaultRoles`).

Côté API, chaque route déclare son accès, sinon elle est refusée :
`@Public()`, `@Authenticated()` ou `@RequirePermission('module.ressource.action')` (code vérifié à la compilation).
Côté web, `useCan('…')` masque l'interface ; ce n'est jamais la seule protection.

**Pas d'escalade** : sans `roles.assignment.manage`, on ne peut pas inviter avec un rôle plus puissant que le sien. Le
Directeur général (titulaire de `roles.assignment.manage`) peut attribuer tous les rôles de son établissement.

## 5. Écrans

`/connexion`, `/connexion/code`, `/connexion/configurer-mfa`, `/changer-mot-de-passe`, `/choisir-etablissement`,
`/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe`, `/invitation`, `/verifier-email`, `/` (accueil : sécurité du compte et
état de la plateforme), `/journal-audit`.
`src/proxy.ts` (Next.js 16) renvoie vers la connexion sans cookie ; le layout protégé relit la session auprès de l'API
et redirige vers l'étape manquante (MFA, mot de passe, établissement).

## 6. Tests

| Exigence du prompt                                                                     | Test                                                                       |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| A ne lit, ne modifie, ne supprime rien de B, même avec un id valide → 404 (scénario 7) | `auth.integration.spec.ts` « isolation » ; `tenant.integration.test.ts`    |
| Requête sans contexte sur un modèle d'établissement : échec                            | `tenant.integration.test.ts`                                               |
| La RLS bloque une requête SQL brute sans contexte                                      | `tenant.integration.test.ts` (lecture : 0 ligne ; écriture : erreur 42501) |
| Tentatives répétées → verrouillage                                                     | `auth.integration.spec.ts` ; `security.test.ts` (paliers)                  |
| Session expirée rejetée                                                                | `auth.integration.spec.ts`                                                 |
| Route sans la permission → 403                                                         | `auth.integration.spec.ts` (et route non déclarée refusée)                 |

S'y ajoutent : MFA (vecteurs RFC 6238, rotation du jeton, codes de secours à usage unique), mots de passe, invitations,
escalade, accès exceptionnel en lecture seule et révocation, journal en ajout seul. Total du dépôt : 103 tests.

Lancer : `pnpm test` (la base `educore_test` doit être migrée : `pnpm --filter @educore/database migrate:test`).

## 7. Exploitation

- Super Admin initial en production : `create-super-admin.js` (voir `DEPLOYMENT.md`, étape 6).
- Variables : `MFA_ENCRYPTION_KEY` (obligatoire, ne jamais changer), `SESSION_IDLE_HOURS` (8), `SESSION_ABSOLUTE_DAYS` (7),
  `LOGIN_IP_MAX_FAILURES` (30), `SMTP_*`, `MAIL_FROM`.

## 8. Limites connues et reste à faire

- **E-mails envoyés directement** (SMTP) : ils passeront par la file BullMQ au module 16. Sans SMTP configuré, une
  invitation échoue proprement (503) au lieu d'être simulée.
- **Événements de connexion hors établissement** (activation du MFA avant le choix de l'établissement, réinitialisation du
  mot de passe) : journalisés au niveau plateforme (`institution_id` nul), donc absents du journal de l'établissement.
  La lecture du journal de plateforme arrive au module 19 (`platform.security_log.read`).
- **Approbation préalable** de l'accès exceptionnel : non prévue (accès immédiat, signalé et révocable). À confirmer.
- **Interface d'administration** des utilisateurs, rôles et invitations : module 03 (l'API d'invitation existe déjà).
- **Tests e2e Playwright** des écrans : navigateurs Playwright non installés sur le poste ; parcours vérifié à la main
  (connexion → configuration MFA → accueil → journal → déconnexion) sur l'application compilée.
- **Non vérifié sur le serveur** : RLS avec les comptes créés par `creer-base.sh`, SMTP de production.

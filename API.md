# API d'EDUCORE

Base : `/api/v1`. Format JSON. Authentification par cookie de session `httpOnly`, à partir du module 01.

## Conventions

| Sujet                              | Règle                                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listes                             | `?page=1&pageSize=20&sort=-createdAt,name&q=texte` ; réponse `{ data: [...], meta: { page, pageSize, total, totalPages } }` (schéma `listQuerySchema` de `@educore/validation`) |
| Montants                           | Entiers FCFA, transmis en **chaîne** (`"500000"`) pour ne jamais perdre de précision                                                                                            |
| Dates                              | ISO 8601 en UTC (`2026-12-10T09:00:00Z`) ; dates civiles en `YYYY-MM-DD`                                                                                                        |
| Erreurs                            | `{ "error": { "code": "…", "message": "… en français", "details": … } }`                                                                                                        |
| Ressource d'un autre établissement | **404** `NOT_FOUND` (jamais 403)                                                                                                                                                |
| Permission manquante               | **403** `FORBIDDEN`                                                                                                                                                             |
| Module désactivé                   | **403** `MODULE_DISABLED` (module 05)                                                                                                                                           |
| Données invalides                  | **400** `VALIDATION_ERROR`, `details` = `[{ path, message }]`                                                                                                                   |
| Traçabilité                        | Chaque réponse porte un en-tête `x-request-id`, repris dans les journaux                                                                                                        |

### Codes d'erreur génériques

| HTTP | `code`                             | Message                                                      |
| ---- | ---------------------------------- | ------------------------------------------------------------ |
| 400  | `VALIDATION_ERROR`                 | Les données envoyées sont invalides.                         |
| 401  | `UNAUTHENTICATED`                  | Vous devez être connecté pour effectuer cette action.        |
| 403  | `FORBIDDEN`                        | Vous n'avez pas la permission d'effectuer cette action.      |
| 404  | `NOT_FOUND`                        | Ressource introuvable.                                       |
| 409  | `CONFLICT` (ou code métier précis) | L'opération est en conflit avec l'état actuel des données.   |
| 429  | `TOO_MANY_REQUESTS`                | Trop de requêtes. Veuillez réessayer dans quelques instants. |
| 500  | `INTERNAL_ERROR`                   | Une erreur interne est survenue. Veuillez réessayer.         |

Les modules ajoutent leurs codes métier (ex. `INVOICE_ALREADY_PAID`) dans la section qui les concerne.

## Points d'accès

### Santé (module 00) — public, sans donnée d'établissement

| Méthode | Chemin                | Réponse                                                                                                                                     |
| ------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/api/v1/health/live` | `200 { "status": "ok" }` tant que le processus répond (sonde « vivant »)                                                                    |
| GET     | `/api/v1/health`      | `200 { "status": "ok", "checks": { "database": "ok", "redis": "ok" } }`, ou **503** avec `"error"` sur le service en panne (sonde « prêt ») |

Chaque vérification est limitée à 2 secondes.

### Authentification et socle (module 01)

Session : cookie `educore_session` (`__Host-educore_session` en HTTPS), `HttpOnly`, `SameSite=Lax`. Les requêtes d'écriture venant d'une autre origine que `APP_URL` sont refusées (`403 ORIGIN_REJECTED`).
Accès : **Public** (sans session), **Connecté** (session complète, sans permission particulière), ou permission du catalogue. États de session : `mfa_setup_required`, `mfa_required`, `password_change_required`, `active`.

| Méthode | Chemin                           | Accès                                  | Corps → réponse                                                                                   |
| ------- | -------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| POST    | `/auth/login`                    | Public                                 | `{ email, password }` → `200 MeResponse` + cookie                                                 |
| POST    | `/auth/logout`                   | Connecté (tout état)                   | → `204`, cookie effacé                                                                            |
| GET     | `/auth/me`                       | Connecté (tout état)                   | → `MeResponse` : utilisateur, état, établissement actif, établissements accessibles, permissions  |
| POST    | `/auth/institution`              | Connecté                               | `{ institutionId }` → `MeResponse` (404 si aucun accès)                                           |
| POST    | `/auth/mfa/setup`                | `mfa_setup_required` ou `active`       | → `{ secret, otpauthUri, qrCodeDataUrl }`                                                         |
| POST    | `/auth/mfa/activate`             | `mfa_setup_required` ou `active`       | `{ code }` → `{ recoveryCodes: string[10] }` + nouveau cookie                                     |
| POST    | `/auth/mfa/verify`               | `mfa_required`                         | `{ code }` ou `{ recoveryCode }` → `204` + nouveau cookie                                         |
| POST    | `/auth/password/forgot`          | Public                                 | `{ email }` → `204` (toujours, compte existant ou non)                                            |
| POST    | `/auth/password/reset`           | Public                                 | `{ token, password }` → `204`, toutes les sessions fermées                                        |
| POST    | `/auth/password/change`          | `password_change_required` ou `active` | `{ currentPassword, newPassword }` → `204` + nouveau cookie, autres sessions fermées              |
| POST    | `/auth/email/verification`       | Connecté                               | → `204` (lien envoyé, 48 h)                                                                       |
| POST    | `/auth/email/verify`             | Public                                 | `{ token }` → `204`                                                                               |
| POST    | `/invitations`                   | `users.user.invite`                    | `{ email, roleId, scopeType?, scopeId? }` → `201 { id, email, expiresAt }` (lien envoyé, 7 jours) |
| GET     | `/invitations/:token`            | Public                                 | → `{ institutionName, email, roleName, accountExists }`                                           |
| POST    | `/invitations/accept`            | Public                                 | `{ token, firstName?, lastName?, password? }` (obligatoires sans compte existant) → `204`         |
| POST    | `/platform/exceptional-access`   | `platform.exceptional_access.request`  | `{ institutionId, reason, durationMinutes (15–480) }` → `201 { id, institutionId, expiresAt }`    |
| GET     | `/exceptional-access`            | `platform.exceptional_access.review`   | liste paginée des accès à l'établissement courant                                                 |
| POST    | `/exceptional-access/:id/revoke` | `platform.exceptional_access.review`   | → `204`                                                                                           |
| GET     | `/audit-logs`                    | `audit.log.read`                       | `?page&pageSize&q&sort=createdAt` (défaut : plus récent d'abord) → liste paginée                  |

Codes métier :

| HTTP | `code`                                                             | Cas                                                                          |
| ---- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| 401  | `INVALID_CREDENTIALS`                                              | E-mail ou mot de passe incorrect (même réponse si le compte n'existe pas)    |
| 401  | `SESSION_EXPIRED`                                                  | Session expirée, révoquée ou compte désactivé                                |
| 403  | `MFA_SETUP_REQUIRED` / `MFA_REQUIRED` / `PASSWORD_CHANGE_REQUIRED` | Étape de connexion à terminer                                                |
| 403  | `NO_ACTIVE_INSTITUTION`                                            | Permission d'établissement demandée sans établissement actif                 |
| 403  | `ROLE_ESCALATION`                                                  | Rôle plus puissant que celui qui invite (voir PERMISSIONS.md §1)             |
| 403  | `ORIGIN_REJECTED`                                                  | Écriture depuis une autre origine                                            |
| 429  | `ACCOUNT_LOCKED`                                                   | Verrouillage progressif : 5 échecs → 15 min, 10 → 1 h, 15 → 24 h             |
| 429  | `TOO_MANY_ATTEMPTS`                                                | Trop d'échecs depuis la même adresse IP (`LOGIN_IP_MAX_FAILURES` sur 15 min) |
| 400  | `MFA_CODE_INVALID` / `TOKEN_INVALID` / `INVALID_PASSWORD`          | Code, lien ou mot de passe actuel incorrect                                  |
| 404  | `INVITATION_INVALID`                                               | Invitation inconnue, expirée, révoquée ou déjà acceptée                      |
| 409  | `ALREADY_MEMBER` / `MFA_ALREADY_ENABLED` / `ALREADY_REVOKED`       | Conflit d'état                                                               |
| 503  | `MAIL_UNAVAILABLE`                                                 | L'e-mail n'a pas pu être envoyé (l'invitation est alors annulée)             |

<!-- Les modules suivants ajoutent ici leurs routes : méthode, chemin, permission requise, corps, réponses. -->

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

### Établissement, campus, salles, années, numérotation (module 02)

Lecture : `institution.settings.read` (DG, Directeur des études, Scolarité, Comptable). Les listes acceptent `?page&pageSize&q&sort` et, pour les éléments archivables, `includeArchived=true`. Fichiers : envoi en `multipart/form-data`, champ `file`, PNG/JPEG/WebP de 2 Mo au plus (format réel vérifié, SVG refusé).

| Méthode              | Chemin                                           | Accès                                        | Corps → réponse                                                               |
| -------------------- | ------------------------------------------------ | -------------------------------------------- | ----------------------------------------------------------------------------- |
| GET                  | `/institution`                                   | `institution.settings.read`                  | → `InstitutionSettings`                                                       |
| PATCH                | `/institution`                                   | `institution.settings.update`                | champs partiels (identité, coordonnées, légal, devise, fuseau, langue) → idem |
| GET                  | `/institution/logo`                              | Connecté (membre)                            | → image                                                                       |
| POST / DELETE        | `/institution/logo`                              | `institution.settings.update`                | fichier → `201 InstitutionSettings` / → `200`                                 |
| POST / DELETE        | `/institution/emblem`                            | `institution.settings.update`                | fichier → `201 InstitutionSettings` / → `200`                                 |
| GET                  | `/institution/emblem`                            | Connecté (membre)                            | → image (version carrée du logo)                                              |
| GET / POST           | `/institution/signatories`                       | `institution.signatory.manage`               | `{ fullName, title, isActive?, sortOrder? }` → `SignatoryDto`                 |
| PATCH / DELETE       | `/institution/signatories/:id`                   | `institution.signatory.manage`               | → `SignatoryDto` / `204` (suppression logique)                                |
| GET / POST / DELETE  | `/institution/signatories/:id/signature\|stamp`  | `institution.signatory.manage`               | image (`Cache-Control: no-store`, chiffrée sur disque)                        |
| GET / POST           | `/campuses`                                      | lecture / `institution.campus.manage`        | `{ code, name, addressLine?, city?, phone?, email?, managerName?, isMain? }`  |
| GET / PATCH / DELETE | `/campuses/:id`                                  | idem                                         | `DELETE` → `409 HAS_LINKED_DATA` si départements ou salles                    |
| POST                 | `/campuses/:id/archive`, `/campuses/:id/restore` | `institution.campus.manage`                  | → `CampusDto`                                                                 |
| GET / POST           | `/departments` (`?campusId`)                     | lecture / `institution.department.manage`    | `{ campusId, code, name, headName? }`                                         |
| GET / PATCH / DELETE | `/departments/:id` (+ `/archive`, `/restore`)    | idem                                         |                                                                               |
| GET / POST           | `/rooms` (`?campusId&type`)                      | lecture / `institution.room.manage`          | `{ campusId, building?, name, type, capacity }`                               |
| GET / PATCH / DELETE | `/rooms/:id` (+ `/archive`, `/restore`)          | idem                                         |                                                                               |
| GET                  | `/academic-years/options`                        | Connecté (membre)                            | → `{ selected, years }` pour le sélecteur du header                           |
| POST                 | `/academic-years/select`                         | Connecté (membre)                            | `{ academicYearId }` → année mémorisée dans la session                        |
| GET / POST           | `/academic-years`                                | lecture / `institution.academic_year.manage` | `{ name, startDate, endDate }` (AAAA-MM-JJ) → `AcademicYearDto` avec périodes |
| GET / PATCH / DELETE | `/academic-years/:id`                            | idem                                         | `DELETE` : année vide, ni courante ni clôturée                                |
| POST                 | `/academic-years/:id/open`, `/set-current`       | `institution.academic_year.manage`           | → `AcademicYearDto`                                                           |
| POST                 | `/academic-years/:id/close`                      | `institution.academic_year.close`            | → `AcademicYearDto` (lecture seule ensuite)                                   |
| POST                 | `/academic-years/:id/periods`                    | `institution.academic_year.manage`           | `{ name, type, startDate, endDate, sortOrder? }` → `AcademicPeriodDto`        |
| PATCH / DELETE       | `/academic-periods/:id`                          | `institution.academic_year.manage`           |                                                                               |
| GET                  | `/numbering-sequences`                           | `institution.numbering.manage`               | → `NumberingSequenceDto[]` (format, aperçu, compteur)                         |
| PUT                  | `/numbering-sequences/:type`                     | `institution.numbering.manage`               | `{ prefix, format, reset }` → `NumberingSequenceDto`                          |

Codes métier :

| HTTP | `code`                                                     | Cas                                                                     |
| ---- | ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| 400  | `INVALID_DATES` / `PERIOD_OUTSIDE_YEAR`                    | Dates inversées ; période hors de son année                             |
| 400  | `FILE_REQUIRED`                                            | Aucun fichier envoyé                                                    |
| 409  | `CODE_TAKEN` / `ROOM_NAME_TAKEN` / `NAME_TAKEN`            | Code de campus ou département, nom de salle ou d'année déjà pris        |
| 409  | `HAS_LINKED_DATA`                                          | Suppression refusée : données rattachées (archiver à la place)          |
| 409  | `CAMPUS_ARCHIVED` / `MAIN_CAMPUS`                          | Campus archivé ; archivage du campus principal                          |
| 409  | `ACADEMIC_YEAR_OVERLAP` / `PERIOD_OVERLAP`                 | Chevauchement entre années ; entre périodes du même type                |
| 409  | `PERIODS_OUTSIDE_YEAR`                                     | Nouvelles dates d'année qui excluent des périodes existantes            |
| 409  | `ACADEMIC_YEAR_CLOSED` / `CURRENT_YEAR` / `INVALID_STATUS` | Année clôturée (lecture seule) ; année courante ; transition impossible |
| 409  | `CURRENT_YEAR_CONFLICT`                                    | Deux désignations simultanées d'année courante                          |
| 413  | `FILE_TOO_LARGE` (ou `PAYLOAD_TOO_LARGE`)                  | Fichier de plus de 2 Mo                                                 |
| 415  | `FILE_TYPE_NOT_ALLOWED`                                    | Le contenu n'est pas une image PNG, JPEG ou WebP                        |

### Module 03 : utilisateurs, rôles, invitations, journal

| Méthode | Chemin                                               | Accès                     | Corps / réponse                                                                             |
| ------- | ---------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------- |
| GET     | `/users`                                             | `users.user.read`         | `?page&pageSize&sort&q&status&roleId` → liste paginée de `UserListItem`                     |
| GET     | `/users/export`                                      | `users.user.read`         | mêmes filtres → fichier Excel                                                               |
| GET     | `/users/:id`                                         | `users.user.read`         | → `UserDetail` (rôles avec portée, sessions actives)                                        |
| PATCH   | `/users/:id`                                         | `users.user.update`       | `{ firstName?, lastName?, phone? }` ; refusé pour un compte membre d'un autre établissement |
| POST    | `/users/:id/deactivate`, `/users/:id/activate`       | `users.user.deactivate`   | → `204` ; désactiver révoque ses sessions dans l'établissement                              |
| GET     | `/users/:id/activity`                                | `users.user.read`         | → journal des actions de la personne (paginé)                                               |
| DELETE  | `/users/:id/sessions/:sessionId`                     | `users.session.revoke`    | → `204`                                                                                     |
| POST    | `/users/:id/sessions/revoke-all`                     | `users.session.revoke`    | → `204`                                                                                     |
| POST    | `/users/:id/roles`                                   | `roles.assignment.manage` | `{ roleId, scopeType?, scopeId? }` → `201 UserRoleDto`                                      |
| DELETE  | `/users/:id/roles/:assignmentId`                     | `roles.assignment.manage` | → `204`                                                                                     |
| GET     | `/roles`, `/roles/:id`                               | `roles.role.read`         | → `RoleDto[]` ; `RoleDetail` (permissions, nombre de titulaires)                            |
| GET     | `/roles/catalog`                                     | `roles.role.read`         | → `PermissionGroup[]` : catalogue en français, par module                                   |
| GET     | `/roles/templates`                                   | `roles.role.manage`       | → `RoleTemplateDto[]` (modèles de départ)                                                   |
| POST    | `/roles`                                             | `roles.role.manage`       | `{ name, description?, templateKey? \| copyFromRoleId? }` → `201 RoleDto`                   |
| PATCH   | `/roles/:id`                                         | `roles.role.manage`       | `{ name?, description? }`                                                                   |
| PUT     | `/roles/:id/permissions`                             | `roles.role.manage`       | `{ permissions: string[] }` → `RoleDetail`                                                  |
| DELETE  | `/roles/:id`                                         | `roles.role.manage`       | → `204` (archivage ; refusé si des personnes l'ont encore)                                  |
| GET     | `/invitations`                                       | `users.user.invite`       | → invitations en attente                                                                    |
| POST    | `/invitations/:id/resend`, `/invitations/:id/revoke` | `users.user.invite`       | → `204` (nouveau lien ; l'ancien ne fonctionne plus)                                        |
| GET     | `/audit-logs`                                        | `audit.log.read`          | `?actorUserId&action&entityType&from&to` en plus → `AuditLogDto` avec libellés français     |

| HTTP | Code                          | Cas                                                                                  |
| ---- | ----------------------------- | ------------------------------------------------------------------------------------ |
| 403  | `ROLE_ESCALATION`             | Donner une permission ou un rôle qu'on ne détient pas, ou modifier ses propres rôles |
| 409  | `LAST_ADMIN`                  | Retirer ou désactiver le dernier directeur général actif                             |
| 409  | `SELF_ACTION`                 | Se désactiver soi-même                                                               |
| 409  | `SHARED_ACCOUNT`              | Modifier l'identité d'un compte aussi membre d'un autre établissement                |
| 409  | `ROLE_ALREADY_ASSIGNED`       | Même rôle, même portée                                                               |
| 409  | `ROLE_LOCKED` / `SYSTEM_ROLE` | Rôle de directeur général verrouillé ; rôle système non modifiable                   |
| 409  | `ROLE_IN_USE`                 | Suppression d'un rôle encore attribué                                                |
| 409  | `NAME_TAKEN`                  | Nom de rôle déjà utilisé (sans tenir compte des majuscules)                          |
| 409  | `USER_DISABLED`               | Attribuer un rôle à un compte désactivé                                              |
| 400  | `UNKNOWN_PERMISSION`          | Permission absente du catalogue                                                      |
| 400  | `SCOPE_NOT_AVAILABLE`         | Portée « classe » : disponible avec le module 04                                     |

### Module 05 : modules, recherche, notifications, tableau de bord

| Méthode | Chemin                                               | Accès                       | Corps / réponse                                                                     |
| ------- | ---------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| GET     | `/institution/modules`                               | `institution.settings.read` | → `InstitutionModuleDto[]` (21 modules, activés par défaut)                         |
| PATCH   | `/institution/modules/:code`                         | `institution.module.toggle` | `{ enabled }` → `InstitutionModuleDto` ; dépendances vérifiées, action auditée      |
| GET     | `/search?q=`                                         | Connecté (membre)           | → `SearchGroup[]` : seulement les données que l'utilisateur a le droit de voir      |
| GET     | `/dashboard/summary`                                 | `dashboard.director.read`   | → `DashboardSummary` : année de travail, indicateurs des modules, dernières actions |
| GET     | `/notifications/summary`                             | Connecté (membre)           | → `{ unread, latest }` (ses notifications seulement)                                |
| GET     | `/notifications` (`?unread=true`)                    | Connecté (membre)           | → liste paginée                                                                     |
| POST    | `/notifications/:id/read`, `/notifications/read-all` | Connecté (membre)           | → `204`                                                                             |

Toute route d'un module désactivé (ou en maintenance) répond `403 MODULE_DISABLED`. Codes : `409 MODULE_DEPENDENCY_DISABLED`
(activer un module sans ses prérequis), `409 MODULE_REQUIRED_BY_OTHERS` (désactiver un module dont un autre dépend).
Exports Excel : `GET <liste>/export` avec les mêmes filtres que la liste (10 000 lignes au plus, `413 EXPORT_TOO_LARGE` au-delà).

<!-- Les modules suivants ajoutent ici leurs routes : méthode, chemin, permission requise, corps, réponses. -->

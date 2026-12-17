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
Accès : **Public** (sans session), **Connecté** (session complète, sans permission particulière), ou permission du catalogue. États de session : `mfa_required`, `password_change_required`, `active`.

| Méthode | Chemin                           | Accès                                  | Corps → réponse                                                                                   |
| ------- | -------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| POST    | `/auth/login`                    | Public                                 | `{ email, password }` → `200 MeResponse` + cookie                                                 |
| POST    | `/auth/logout`                   | Connecté (tout état)                   | → `204`, cookie effacé                                                                            |
| GET     | `/auth/me`                       | Connecté (tout état)                   | → `MeResponse` : utilisateur, état, établissement actif, établissements accessibles, permissions  |
| PATCH   | `/auth/profile`                  | Connecté                               | `{ firstName?, lastName? }` → `MeResponse` ; chacun corrige son propre nom (action tracée)        |
| GET     | `/auth/sessions`                 | Connecté                               | → `MySessionDto[]` : mes sessions ouvertes, tous établissements, `current` pour cet appareil      |
| DELETE  | `/auth/sessions/:id`             | Connecté                               | → `204` ; session d'un autre → `404` ; session courante → `409 CURRENT_SESSION`                   |
| POST    | `/auth/sessions/revoke-others`   | Connecté                               | → `{ revoked }` : ferme toutes mes autres sessions                                                |
| POST    | `/auth/institution`              | Connecté                               | `{ institutionId }` → `MeResponse` (404 si aucun accès)                                           |
| POST    | `/auth/mfa/send`                 | `mfa_required`                         | → `{ sentTo, expiresAt, resendAfter }` ; 429 `MFA_CODE_TOO_SOON` (1 min), 503 `MFA_CODE_NOT_SENT` |
| POST    | `/auth/mfa/verify`               | `mfa_required`                         | `{ code }` (reçu par e-mail, D-84) → `204` + nouveau cookie                                       |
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

| Méthode              | Chemin                                           | Accès                                        | Corps → réponse                                                                                                    |
| -------------------- | ------------------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET                  | `/institution`                                   | `institution.settings.read`                  | → `InstitutionSettings`                                                                                            |
| PATCH                | `/institution`                                   | `institution.settings.update`                | champs partiels (identité, coordonnées, légal, devise, fuseau, langue) → idem                                      |
| GET                  | `/institution/logo`                              | Connecté (membre)                            | → image                                                                                                            |
| POST / DELETE        | `/institution/logo`                              | `institution.settings.update`                | fichier → `201 InstitutionSettings` / → `200`                                                                      |
| POST / DELETE        | `/institution/emblem`                            | `institution.settings.update`                | fichier → `201 InstitutionSettings` / → `200`                                                                      |
| GET                  | `/institution/emblem`                            | Connecté (membre)                            | → image (version carrée du logo)                                                                                   |
| GET / POST           | `/institution/signatories`                       | `institution.signatory.manage`               | `{ fullName, title, isActive?, sortOrder? }` → `SignatoryDto`                                                      |
| PATCH / DELETE       | `/institution/signatories/:id`                   | `institution.signatory.manage`               | → `SignatoryDto` / `204` (suppression logique)                                                                     |
| GET / POST / DELETE  | `/institution/signatories/:id/signature\|stamp`  | `institution.signatory.manage`               | image (`Cache-Control: no-store`, chiffrée sur disque)                                                             |
| GET / POST           | `/campuses`                                      | lecture / `institution.campus.manage`        | `{ code, name, addressLine?, city?, phone?, email?, managerName?, isMain? }`                                       |
| GET / PATCH / DELETE | `/campuses/:id`                                  | idem                                         | `DELETE` → `409 HAS_LINKED_DATA` si départements ou salles                                                         |
| POST                 | `/campuses/:id/archive`, `/campuses/:id/restore` | `institution.campus.manage`                  | → `CampusDto`                                                                                                      |
| GET                  | `/campuses/options`                              | Connecté (membre)                            | → `{ selected, campuses }` (campus actifs) pour le sélecteur du header                                             |
| POST                 | `/campuses/select`                               | Connecté (membre)                            | `{ campusId \| null }` → campus mémorisé dans la session (filtre par défaut des listes) ; `404` hors établissement |
| GET / POST           | `/departments` (`?campusId`)                     | lecture / `institution.department.manage`    | `{ campusId, code, name, headName? }`                                                                              |
| GET / PATCH / DELETE | `/departments/:id` (+ `/archive`, `/restore`)    | idem                                         |                                                                                                                    |
| GET / POST           | `/rooms` (`?campusId&type`)                      | lecture / `institution.room.manage`          | `{ campusId, building?, name, type, capacity }`                                                                    |
| GET / PATCH / DELETE | `/rooms/:id` (+ `/archive`, `/restore`)          | idem                                         |                                                                                                                    |
| GET                  | `/academic-years/options`                        | Connecté (membre)                            | → `{ selected, years }` pour le sélecteur du header                                                                |
| POST                 | `/academic-years/select`                         | Connecté (membre)                            | `{ academicYearId }` → année mémorisée dans la session                                                             |
| GET / POST           | `/academic-years`                                | lecture / `institution.academic_year.manage` | `{ name, startDate, endDate }` (AAAA-MM-JJ) → `AcademicYearDto` avec périodes                                      |
| GET / PATCH / DELETE | `/academic-years/:id`                            | idem                                         | `DELETE` : année vide, ni courante ni clôturée                                                                     |
| POST                 | `/academic-years/:id/open`, `/set-current`       | `institution.academic_year.manage`           | → `AcademicYearDto`                                                                                                |
| POST                 | `/academic-years/:id/close`                      | `institution.academic_year.close`            | → `AcademicYearDto` (lecture seule ensuite)                                                                        |
| POST                 | `/academic-years/:id/periods`                    | `institution.academic_year.manage`           | `{ name, type, startDate, endDate, sortOrder? }` → `AcademicPeriodDto`                                             |
| PATCH / DELETE       | `/academic-periods/:id`                          | `institution.academic_year.manage`           |                                                                                                                    |
| GET                  | `/numbering-sequences`                           | `institution.numbering.manage`               | → `NumberingSequenceDto[]` (format, aperçu, compteur)                                                              |
| PUT                  | `/numbering-sequences/:type`                     | `institution.numbering.manage`               | `{ prefix, format, reset }` → `NumberingSequenceDto`                                                               |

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

| Méthode | Chemin                                               | Accès                     | Corps / réponse                                                                                                                        |
| ------- | ---------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/users`                                             | `users.user.read`         | `?page&pageSize&sort&q&status&roleId` → liste paginée de `UserListItem`                                                                |
| GET     | `/users/export`                                      | `users.user.read`         | mêmes filtres → fichier Excel                                                                                                          |
| GET     | `/users/:id`                                         | `users.user.read`         | → `UserDetail` (rôles avec portée, sessions actives)                                                                                   |
| PATCH   | `/users/:id`                                         | `users.user.update`       | `{ firstName?, lastName?, phone? }` ; refusé pour un compte membre d'un autre établissement                                            |
| POST    | `/users/:id/deactivate`, `/users/:id/activate`       | `users.user.deactivate`   | → `204` ; désactiver révoque ses sessions dans l'établissement                                                                         |
| GET     | `/users/:id/activity`                                | `users.user.read`         | → journal des actions de la personne (paginé)                                                                                          |
| DELETE  | `/users/:id/sessions/:sessionId`                     | `users.session.revoke`    | → `204`                                                                                                                                |
| POST    | `/users/:id/sessions/revoke-all`                     | `users.session.revoke`    | → `204`                                                                                                                                |
| POST    | `/users/:id/roles`                                   | `roles.assignment.manage` | `{ roleId, scopeType?, scopeId? }` → `201 UserRoleDto` (portée : établissement, campus, département ou classe ; classe inconnue → 404) |
| DELETE  | `/users/:id/roles/:assignmentId`                     | `roles.assignment.manage` | → `204`                                                                                                                                |
| GET     | `/roles`, `/roles/:id`                               | `roles.role.read`         | → `RoleDto[]` ; `RoleDetail` (permissions, nombre de titulaires)                                                                       |
| GET     | `/roles/catalog`                                     | `roles.role.read`         | → `PermissionGroup[]` : catalogue en français, par module                                                                              |
| GET     | `/roles/templates`                                   | `roles.role.manage`       | → `RoleTemplateDto[]` (modèles de départ)                                                                                              |
| POST    | `/roles`                                             | `roles.role.manage`       | `{ name, description?, templateKey? \| copyFromRoleId? }` → `201 RoleDto`                                                              |
| PATCH   | `/roles/:id`                                         | `roles.role.manage`       | `{ name?, description? }`                                                                                                              |
| PUT     | `/roles/:id/permissions`                             | `roles.role.manage`       | `{ permissions: string[] }` → `RoleDetail`                                                                                             |
| DELETE  | `/roles/:id`                                         | `roles.role.manage`       | → `204` (archivage ; refusé si des personnes l'ont encore)                                                                             |
| GET     | `/invitations`                                       | `users.user.invite`       | → invitations en attente                                                                                                               |
| POST    | `/invitations/:id/resend`, `/invitations/:id/revoke` | `users.user.invite`       | → `204` (nouveau lien ; l'ancien ne fonctionne plus)                                                                                   |
| GET     | `/audit-logs`                                        | `audit.log.read`          | `?actorUserId&action&entityType&from&to` en plus → `AuditLogDto` avec libellés français                                                |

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

### Module 04 : structure académique, maquettes, règles de calcul

Lecture : `academics.structure.read` ; structure (diplômes, formations, niveaux, spécialités, matières, classes) :
`academics.structure.manage` ; maquettes : `academics.curriculum.manage` ; règles de calcul : `academics.grading_rule.manage`.

| Méthode         | Chemin                                                         | Accès               | Corps / réponse                                                                                                                                                                              |
| --------------- | -------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET             | `/academics/tree`                                              | lecture             | → `AcademicTreeDegree[]` : diplômes → formations → niveaux (éléments actifs)                                                                                                                 |
| GET/POST        | `/degrees`                                                     | lecture / structure | `{ code, name, cycle?, system: lmd\|classic\|modular, periodKind, periodsPerLevel, description? }`                                                                                           |
| GET/PATCH       | `/degrees/:id`                                                 | lecture / structure | → `DegreeDto` ; réduire `periodsPerLevel` sous des UE existantes → `409 PERIODS_IN_USE`                                                                                                      |
| POST            | `/degrees/:id/archive`, `/degrees/:id/restore`                 | structure           | archivage refusé si des formations actives → `409 HAS_ACTIVE_PROGRAMS`                                                                                                                       |
| GET/POST        | `/programs` (`?degreeId&departmentId`)                         | lecture / structure | `{ degreeId, departmentId?, code, name, type, description? }`                                                                                                                                |
| POST            | `/programs/setup`                                              | manage              | filière complète (D-110) : `name`, `code`, `format` (`licence` \| `one_year` \| `two_years` \| `master`), `academicYearId?`, `classesPerLevel`, `campusId?`, `capacity?` → `{ id, classes }` |
| GET             | `/programs/import/template`                                    | manage              | modèle Excel des filières                                                                                                                                                                    |
| POST            | `/programs/import`                                             | manage              | multipart `file`, `academicYearId?`, `apply` (`false` : aperçu) → `ProgramImportResultDto` ; `422 IMPORT_INVALID`, `400 IMPORT_FILE_INVALID`                                                 |
| GET/PATCH       | `/programs/:id`                                                | lecture / structure | → `ProgramDetail` (niveaux, spécialités, découpage du diplôme)                                                                                                                               |
| POST            | `/programs/:id/archive`, `/programs/:id/restore`               | structure           |                                                                                                                                                                                              |
| POST            | `/programs/:id/levels`                                         | structure           | `{ code, name, rank }` → `LevelDto` ; rang déjà pris → `409 LEVEL_TAKEN`                                                                                                                     |
| PATCH/DELETE    | `/levels/:id`                                                  | structure           | suppression refusée si utilisé (UE, classes) → `409 LEVEL_IN_USE`                                                                                                                            |
| POST            | `/programs/:id/specializations`                                | structure           | `{ code, name }`                                                                                                                                                                             |
| PATCH / POST    | `/specializations/:id`, `…/archive`, `…/restore`               | structure           |                                                                                                                                                                                              |
| GET/POST        | `/subjects` (`?courseType`), `/subjects/export`                | lecture / structure | catalogue : `{ code, name, description?, courseTypes[], defaultHours?, defaultCoefficient?, defaultCredits? }`                                                                               |
| GET/PATCH, POST | `/subjects/:id`, `…/archive`, `…/restore`                      | lecture / structure |                                                                                                                                                                                              |
| GET/POST        | `/classes` (`?academicYearId&programId&levelId`)               | lecture / structure | `{ academicYearId, programId, levelId, specializationId?, campusId?, code, name, capacity? }`                                                                                                |
| GET/PATCH, POST | `/classes/:id`, `…/archive`, `…/restore`                       | lecture / structure | niveau ou spécialité d'une autre formation → `422 INCONSISTENT_STRUCTURE`                                                                                                                    |
| GET/POST        | `/curricula` (`?academicYearId&programId`)                     | lecture / maquettes | `{ programId, academicYearId, specializationId?, notes? }` ; doublon → `409 CURRICULUM_EXISTS`                                                                                               |
| GET/PATCH       | `/curricula/:id`                                               | lecture / maquettes | → `CurriculumDetail` : niveaux → périodes → UE → matières, totaux de crédits et d'heures                                                                                                     |
| POST            | `/curricula/:id/duplicate`                                     | maquettes           | `{ academicYearId }` → copie complète dans une transaction ; même année → `409 SAME_ACADEMIC_YEAR`                                                                                           |
| POST            | `/curricula/:id/units`                                         | maquettes           | `{ levelId, periodIndex, code, name, credits, coefficient, isOptional }` ; période hors découpage → `422 PERIOD_OUT_OF_RANGE`                                                                |
| PATCH/DELETE    | `/teaching-units/:id`                                          | maquettes           |                                                                                                                                                                                              |
| POST            | `/teaching-units/:id/subjects`                                 | maquettes           | `{ subjectId, coefficient?, credits?, lectureHours…, isOptional }` : valeurs absentes reprises du catalogue puis figées ; doublon → `409 SUBJECT_ALREADY_IN_UNIT`                            |
| PATCH/DELETE    | `/curriculum-subjects/:id`                                     | maquettes           |                                                                                                                                                                                              |
| GET             | `/curricula/:id/grading-structure?levelId=`                    | lecture             | → `GradingPeriod[]` : structure prête pour le moteur de calcul                                                                                                                               |
| GET             | `/grading-rules` (`?degreeId&programId`), `/grading-rules/:id` | lecture             | versions en vigueur ; détail avec l'historique des versions                                                                                                                                  |
| GET             | `/grading-rules/presets`                                       | lecture             | modèles de départ (LMD avec / sans compensation, classique à coefficients)                                                                                                                   |
| GET             | `/grading-rules/resolve?programId&academicYearId?`             | lecture             | → `{ rule, source }` : la règle la plus précise applicable                                                                                                                                   |
| POST            | `/grading-rules`                                               | règles              | `{ scope, degreeId?, programId?, academicYearId?, name, config, changeNote? }` → nouvelle version                                                                                            |
| POST            | `/grading-rules/:id/retire`                                    | règles              | retire la version en vigueur (la règle plus générale s'applique) ; déjà remplacée → `409 RULE_SUPERSEDED`                                                                                    |
| POST            | `/grading-rules/simulate`                                      | lecture             | `{ config, periods, marks, retakeMarks? }` → `GradingResult` ; rien n'est enregistré ; note illisible → `422 INVALID_MARK`                                                                   |

Autres codes : `409 CODE_TAKEN` (code déjà utilisé, sans tenir compte des majuscules), `409 DEGREE_ARCHIVED` /
`PROGRAM_ARCHIVED` / `SUBJECT_ARCHIVED` (rattachement à un élément archivé), `409 PROGRAM_HAS_CURRICULA` (changer le
diplôme d'une formation qui a des maquettes), `409 ACADEMIC_YEAR_CLOSED` (maquette ou classe d'une année clôturée),
`409 RULE_CONCURRENT_UPDATE` (deux versions enregistrées en même temps).

### Module 05 : modules, recherche, notifications, tableau de bord

| Méthode | Chemin                                               | Accès                       | Corps / réponse                                                                |
| ------- | ---------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------ |
| GET     | `/institution/modules`                               | `institution.settings.read` | → `InstitutionModuleDto[]` (21 modules, activés par défaut)                    |
| PATCH   | `/institution/modules/:code`                         | `institution.module.toggle` | `{ enabled }` → `InstitutionModuleDto` ; dépendances vérifiées, action auditée |
| GET     | `/search?q=`                                         | Connecté (membre)           | → `SearchGroup[]` : seulement les données que l'utilisateur a le droit de voir |
| GET     | `/dashboard` (`?refresh=1`)                          | connecté                    | → `DashboardDto` : cartes autorisées (module 18), catalogue, `customized`      |
| GET     | `/notifications/summary`                             | Connecté (membre)           | → `{ unread, latest }` (ses notifications seulement)                           |
| GET     | `/notifications` (`?unread=true`)                    | Connecté (membre)           | → liste paginée                                                                |
| POST    | `/notifications/:id/read`, `/notifications/read-all` | Connecté (membre)           | → `204`                                                                        |

Toute route d'un module désactivé (ou en maintenance) répond `403 MODULE_DISABLED`. Codes : `409 MODULE_DEPENDENCY_DISABLED`
(activer un module sans ses prérequis), `409 MODULE_REQUIRED_BY_OTHERS` (désactiver un module dont un autre dépend).
Exports Excel : `GET <liste>/export` avec les mêmes filtres que la liste (10 000 lignes au plus, `413 EXPORT_TOO_LARGE` au-delà).

### Module 06 : admissions et candidatures

Permissions : campagnes et pièces `admissions.campaign.read` / `admissions.campaign.manage` ; dossiers
`admissions.application.read` ; statut, pièces, évaluateurs, propositions, lettres `admissions.application.update_status` ;
évaluation `admissions.application.review` ; validation `admissions.decision.validate` ; frais `admissions.fee.confirm` ;
inscription `admissions.application.convert`.

| Méthode      | Chemin                                                                               | Accès           | Corps / réponse                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| GET/POST     | `/admission-campaigns` (`?status&academicYearId&q`)                                  | lecture / gérer | `{ academicYearId, title, description?, conditions?, opensOn, closesOn, applicationFee, criteria[] }`                            |
| GET/PATCH    | `/admission-campaigns/:id`                                                           | lecture / gérer | → `CampaignDetail` (formations, dossiers par statut) ; archivée → `409 CAMPAIGN_ARCHIVED`                                        |
| PUT          | `/admission-campaigns/:id/programs`                                                  | gérer           | `{ programs: [{ programId, levelId?, capacity? }] }` ; formation retirée avec dossiers → `409 PROGRAM_HAS_APPLICATIONS`          |
| POST         | `/admission-campaigns/:id/publish` · `/close` · `/archive`                           | gérer           | sans formation → `409 CAMPAIGN_WITHOUT_PROGRAM` ; `409 INVALID_TRANSITION`                                                       |
| GET          | `/admission-campaigns/:id/admitted.pdf`                                              | dossiers        | liste des admis par formation (PDF signé)                                                                                        |
| GET/POST     | `/required-documents` (`?programId`)                                                 | lecture / gérer | `{ programId?, code, label, description?, isRequired, acceptedFormats[], maxSizeMb, sortOrder? }` ; `409 CODE_TAKEN`             |
| PATCH/DELETE | `/required-documents/:id`                                                            | gérer           | suppression logique                                                                                                              |
| GET          | `/applications` (`?campaignId&programId&status&mine&q&sort`), `/applications/export` | dossiers        | brouillons exclus sauf `status=draft`                                                                                            |
| GET          | `/applications/reviewer-options`                                                     | statut          | → `ReviewerOption[]` (membres ayant le droit d'évaluer)                                                                          |
| GET          | `/applications/:id`                                                                  | dossiers        | → `ApplicationDetail` (évaluations seulement avec `…review`, transitions autorisées)                                             |
| POST         | `/applications/:id/status`                                                           | statut          | `{ status, reason?, visibleToApplicant }` ; `409 INVALID_TRANSITION` ; « incomplet » sans motif → `400`                          |
| GET          | `/applications/:id/documents/:documentId/file`                                       | dossiers        | fichier (`no-store`)                                                                                                             |
| POST         | `/applications/:id/documents/:documentId/review`                                     | statut          | `{ status: accepted\|rejected, comment? }` (commentaire obligatoire pour un refus)                                               |
| POST         | `/applications/:id/fee`                                                              | frais           | `{ reference }` : en attente de paiement → soumise ; sinon `409 FEE_NOT_EXPECTED`                                                |
| PUT          | `/applications/:id/reviewers`                                                        | statut          | `{ userIds[] }` ; personne sans droit d'évaluer → `409 NOT_A_REVIEWER`                                                           |
| PUT          | `/applications/:id/my-review`                                                        | évaluation      | `{ scores, recommendation?, comment?, submit }` ; non affecté → `403 REVIEW_NOT_ASSIGNED` ; `409 REVIEW_SUBMITTED`               |
| POST         | `/applications/:id/decision`                                                         | statut          | `{ decision: accepted\|refused\|waitlisted, reason? }` ; `409 NOT_DECIDABLE`                                                     |
| POST         | `/applications/:id/decision/validate`                                                | validation      | `{ approve, reason? }` (motif obligatoire pour écarter) ; `409 NO_PENDING_DECISION`                                              |
| POST         | `/applications/:id/convert`                                                          | inscription     | idempotent → `ApplicationDetail & { alreadyConverted }` ; publie `admission.accepted` ; `409 NOT_ACCEPTED`                       |
| POST         | `/applications/:id/letters/:kind`                                                    | statut          | `kind` : acknowledgement, convocation, admission, refusal ; `{ date?, time?, place?, note? }` → PDF ; `409 LETTER_NOT_AVAILABLE` |

**Espace candidat** (`/public/admissions/:slug`, établissement désigné par son adresse ; module désactivé → `404`) :

| Méthode     | Chemin                                                                         | Accès              | Corps / réponse                                                                                            |
| ----------- | ------------------------------------------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------- |
| GET         | `/public/admissions/:slug`                                                     | Public             | → `PublicAdmissionsDto` (établissement, campagnes ouvertes)                                                |
| GET         | `/public/admissions/:slug/logo`                                                | Public             | logo de l'établissement                                                                                    |
| POST        | `/public/admissions/:slug/register`                                            | Public, 5/h par IP | `{ firstName, lastName, email, password, website? }` → `{ message }` identique que l'adresse existe ou non |
| GET/POST    | `/public/admissions/:slug/applications`                                        | Connecté           | ses dossiers ; `{ campaignId }` → nouveau brouillon ou dossier en cours ; `409 CAMPAIGN_CLOSED`            |
| GET/PATCH   | `/public/admissions/:slug/applications/:id`                                    | Connecté           | brouillon partiel ; dossier déposé → `409 APPLICATION_LOCKED` ; dossier d'un autre → `404`                 |
| POST/DELETE | `…/applications/:id/documents/:requiredDocumentId` · `…/documents/:documentId` | Connecté           | multipart `file` ; format et taille de la pièce exigée                                                     |
| GET         | `…/applications/:id/documents/:documentId/file`                                | Connecté           | sa pièce                                                                                                   |
| POST        | `…/applications/:id/submit`                                                    | Connecté           | `403 EMAIL_NOT_VERIFIED`, `400 MISSING_FIELDS`, `409 MISSING_DOCUMENTS`, `409 CAMPAIGN_CLOSED`             |
| POST        | `…/applications/:id/withdraw`                                                  | Connecté           | `{ reason? }` → annulée ; `409 NOT_WITHDRAWABLE`                                                           |
| GET         | `…/applications/:id/acknowledgement.pdf`                                       | Connecté           | accusé de réception                                                                                        |

Trop de requêtes sur une route publique : `429 TOO_MANY_REQUESTS` (D-27).

### Module 07 : étudiants et inscriptions

Permissions : lecture `students.student.read` (limitée à la portée, hors portée → `404`) ; création
`students.student.create` ; modification, photo et pièces `students.student.update` ; statut `students.status.change` ;
inscription `students.enrollment.create` ; classe et annulation `students.enrollment.update` ; tuteurs
`students.guardian.manage` ; validation des pièces `students.document.validate` ; import `students.import.run` ;
exports `students.export.run`.

| Méthode      | Chemin                                                                           | Accès            | Corps / réponse                                                                                                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET          | `/students` (`?academicYearId&programId&levelId&classId&campusId&status&q&sort`) | lecture          | → `StudentListItem[]` paginés ; inscription affichée : celle de l'année demandée (année de travail par défaut)                                                                                                                                     |
| GET          | `/students/export` · `/students/export.pdf`                                      | exports          | Excel (10 000 lignes au plus) · PDF sur papier à en-tête (2 000) ; au-delà `400 EXPORT_TOO_LARGE`                                                                                                                                                  |
| GET          | `/students/duplicates` (`?firstName&lastName&birthDate&phone&email`)             | création         | → `DuplicateCandidate[]` (motifs : identité, téléphone, e-mail)                                                                                                                                                                                    |
| POST         | `/students`                                                                      | création         | `{ student, enrollment?, confirmDuplicate }` → `StudentDetail` ; `409 POSSIBLE_DUPLICATE` (détails : dossiers) ; `409 NO_ACADEMIC_YEAR`                                                                                                            |
| GET/PATCH    | `/students/:id`                                                                  | lecture / modif. | → `StudentDetail` (inscriptions, tuteurs, pièces, historique, transitions autorisées)                                                                                                                                                              |
| POST         | `/students/:id/status`                                                           | statut           | `{ status, reason }` ; `409 INVALID_TRANSITION`, `409 STATUS_CHANGED`                                                                                                                                                                              |
| GET/PUT      | `/students/:id/photo`                                                            | lecture / modif. | multipart `file` (PNG, JPEG, WebP) ; sans photo → `404`                                                                                                                                                                                            |
| POST         | `/students/:id/enrollments`                                                      | inscription      | `{ academicYearId, programId, levelId, classId, specializationId?, type, isSecondary, enrolledOn?, notes? }` ; `409 ALREADY_ENROLLED`, `409 NO_PRINCIPAL_ENROLLMENT`, `409 CLASS_FULL`, `409 STUDENT_NOT_ENROLLABLE`, `422 INCONSISTENT_STRUCTURE` |
| PATCH        | `/enrollments/:id`                                                               | classe           | `{ classId?, notes? }` → `StudentDetail` ; inscription close → `409 ENROLLMENT_CLOSED`                                                                                                                                                             |
| POST         | `/enrollments/:id/cancel`                                                        | classe           | `{ reason }` → `StudentDetail`                                                                                                                                                                                                                     |
| POST         | `/enrollments/bulk-reenroll`                                                     | inscription      | `{ academicYearId, items: [{ studentId, programId, levelId, classId }] }` (500 au plus) → `{ enrolled }` ; `409 BULK_REENROLL_FAILED`                                                                                                              |
| POST         | `/students/:id/guardians`                                                        | tuteurs          | `{ guardianId \| guardian, relationship, isPrimary, canViewResults, canViewAttendance, canViewFinance }` ; `409 GUARDIAN_ALREADY_LINKED`                                                                                                           |
| PATCH/DELETE | `/student-guardians/:id`                                                         | tuteurs          | droits, tuteur principal, coordonnées du tuteur (`guardian`) ; retrait du lien                                                                                                                                                                     |
| GET          | `/guardians?q=`                                                                  | tuteurs          | → `GuardianOption[]` (2 caractères au moins)                                                                                                                                                                                                       |
| POST         | `/students/:id/documents`                                                        | modif.           | multipart `label`, `code?`, `file` (PDF ou image, 10 Mo)                                                                                                                                                                                           |
| GET          | `/students/:id/documents/:documentId/file`                                       | lecture          | fichier (`no-store`)                                                                                                                                                                                                                               |
| POST         | `/students/:id/documents/:documentId/review`                                     | validation       | `{ status: validated\|rejected, comment? }` (motif obligatoire pour un refus)                                                                                                                                                                      |
| DELETE       | `/students/:id/documents/:documentId`                                            | modif.           | suppression logique                                                                                                                                                                                                                                |
| GET          | `/students/class-counts`                                                         | read             | `academicYearId` → `{ classes, unassigned }` : effectifs actifs par classe et par filière sans classe, dans la portée de l'utilisateur                                                                                                             |
| GET          | `/students/import/template`                                                      | import           | modèle Excel                                                                                                                                                                                                                                       |
| POST         | `/students/import/preview` · `/students/import`                                  | import           | multipart `file`, `academicYearId?`, `classId?` (classe des lignes sans code), `mode` (`all_or_nothing` \| `row_by_row`) → `ImportPreview` · `ImportResult` ; `422 IMPORT_INVALID` (rapport par ligne), `400 IMPORT_FILE_INVALID`                  |

Événement consommé : `admission.accepted` (création de l'étudiant, D-28).

### Module 08 : documents, cartes, vérification

Permissions : modèles `documents.template.manage` ; émission depuis la fiche `documents.document.generate` (carte :
`documents.card.generate` en plus) ; lecture du registre `documents.document.read` (limitée à la portée des dossiers,
hors portée → `404`) ; révocation `documents.document.revoke` ; demandes `documents.request.create` ; traitement
`documents.request.approve` ; cartes `documents.card.generate`.

| Méthode    | Chemin                                                | Accès      | Corps / réponse                                                                                                                                                                         |
| ---------- | ----------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET        | `/document-templates`                                 | modèles    | → `DocumentTemplateSummary[]` (personnalisé ou défaut, version)                                                                                                                         |
| GET/PUT    | `/document-templates/:key`                            | modèles    | → `DocumentTemplateDetail` (texte par défaut, texte actuel, variables) · `{ title, body, css? }` ; `400 TEMPLATE_INVALID` (variable inconnue, `{{#if}}` non fermé, script, CSS externe) |
| DELETE     | `/document-templates/:key`                            | modèles    | retire la personnalisation → `DocumentTemplateDetail` (défaut)                                                                                                                          |
| GET / POST | `/document-templates/:key/preview`                    | modèles    | PDF « SPÉCIMEN » du modèle enregistré · du texte envoyé `{ title, body, css? }`                                                                                                         |
| GET        | `/documents` (`?studentId&templateKey&status&q&sort`) | lecture    | → `GeneratedDocumentDto[]` paginés (numéro, titulaire, état valide / expiré / révoqué, lien de vérification)                                                                            |
| GET        | `/documents/:id` · `/documents/:id/file`              | lecture    | → `GeneratedDocumentDto` · PDF tel qu'émis ; empreinte différente → `500 DOCUMENT_ALTERED`                                                                                              |
| POST       | `/documents/:id/revoke`                               | révocation | `{ reason }` → `GeneratedDocumentDto` ; `409 ALREADY_REVOKED`                                                                                                                           |
| POST       | `/students/:id/issued-documents`                      | émission   | `{ templateKey, purpose? }` → `GeneratedDocumentDto` ; `409 STUDENT_NOT_ACTIVE`, `409 NOT_ENROLLED`                                                                                     |
| POST       | `/students/:id/card`                                  | cartes     | → `GeneratedDocumentDto` (carte CR80 recto-verso)                                                                                                                                       |
| POST       | `/cards/batch`                                        | cartes     | `{ classId }` → planche PDF A4 (en-tête `X-Cards-Count`) ; `409 EMPTY_CLASS`, `400 BATCH_TOO_LARGE` (200 au plus)                                                                       |
| GET / POST | `/document-requests` (`?status&studentId&q&sort`)     | demandes   | → `DocumentRequestDto[]` paginés · `{ studentId, templateKey, purpose?, copies }` ; `409 REQUEST_PENDING`                                                                               |
| POST       | `/document-requests/:id/review`                       | traitement | `{ decision: approve\|reject, note? }` (motif obligatoire pour un refus) ; la validation émet le document ; `409 REQUEST_CLOSED`                                                        |
| POST       | `/document-requests/:id/cancel`                       | demandes   | auteur de la demande ou traitement ; `409 REQUEST_CLOSED`                                                                                                                               |
| GET        | `/public/verify/:code`                                | public     | → `PublicVerificationDto` (type, numéro, établissement, dates, état, nom masqué) ; inconnu ou mal formé → `404` ; 30 appels par minute et par IP (`429`)                                |

Les lettres d'admission et de refus (`/applications/:id/letters/admission|refusal`, module 06) sont émises comme
documents officiels (D-33).

### Module 09 : enseignants, affectations, heures, vacations

Permissions : lecture `teachers.teacher.read` (enseignant : ses propres données, sinon `404`) ; profils et pièces
`teachers.teacher.manage` ; contrats `teachers.contract.manage` (lecture : `teachers.payroll.read`) ; affectations
`teachers.assignment.manage` ; disponibilités `teachers.availability.update` ; validation des heures et états de
vacation `teachers.hours.validate` ; vacations en lecture `teachers.payroll.read`.

| Méthode             | Chemin                                                                                 | Accès                  | Corps / réponse                                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET / POST          | `/teachers` (`?status&departmentId&includeArchived&q&sort`)                            | lecture · profils      | → `TeacherSummaryDto[]` paginés · `TeacherInput` ; `400` compte non membre, `409 USER_ALREADY_TEACHER`, `409 EMPLOYEE_NUMBER_TAKEN`                |
| GET                 | `/teachers/me`                                                                         | lecture                | profil lié au compte connecté ; `404` sans profil                                                                                                  |
| GET / PATCH         | `/teachers/:id`                                                                        | lecture · profils      | → `TeacherDetailDto` (pièces comprises)                                                                                                            |
| POST                | `/teachers/:id/archive` · `/teachers/:id/restore`                                      | profils                | → `TeacherDetailDto`                                                                                                                               |
| POST / GET / DELETE | `/teachers/:id/documents` · `/:documentId/file` · `/:documentId`                       | profils · lecture      | multipart `file`, `kind`, `label` (PDF ou image, 10 Mo)                                                                                            |
| GET / POST          | `/teachers/:id/contracts`                                                              | vacations · contrats   | → `TeacherContractDto[]` · `{ type, startDate, endDate?, hourlyRate?, annualHours?, reference?, notes? }` ; `409 CONTRACT_OVERLAP`                 |
| PUT / DELETE        | `/teachers/:id/contracts/:contractId`                                                  | contrats               | suppression refusée si des heures validées en relèvent (`409 CONTRACT_IN_USE`)                                                                     |
| GET / PUT           | `/teachers/:id/availability`                                                           | lecture · dispo.       | → `TeacherAvailabilityDto` · `{ slots: [{ weekday 1–7, start "HH:MM", end }] }` (remplace tout ; chevauchement → `400`)                            |
| POST / DELETE       | `/teachers/:id/unavailabilities` · `/:unavailabilityId`                                | dispo.                 | `{ startsAt, endsAt, reason? }` (ISO avec fuseau)                                                                                                  |
| GET                 | `/teachers/:id/workload` (`?academicYearId`)                                           | lecture                | → `TeacherWorkloadDto` : par affectation et au total prévu / fait / à valider / restant, service dû, heures complémentaires                        |
| GET / POST          | `/teaching-assignments` (`?teacherId&classId&subjectId&academicYearId&includeEnded&q`) | lecture · affectations | → `AssignmentDto[]` (volumes) · `{ teacherId, subjectId, classId, courseType, plannedHours, notes? }` ; `409 ASSIGNMENT_EXISTS`, `409 YEAR_CLOSED` |
| GET / PATCH         | `/teaching-assignments/:id`                                                            | lecture · affectations | `{ plannedHours?, notes? }`                                                                                                                        |
| POST                | `/teaching-assignments/:id/end`                                                        | affectations           | termine l'affectation (accès retiré, historique conservé) ; émet `teachers.assignment.changed`                                                     |
| GET / POST          | `/teaching-hours` (`?teacherId&assignmentId&status&from&to`)                           | lecture                | → `TeachingHoursDto[]` · `{ assignmentId, sessionDate, minutes 15–720, note? }` (enseignant : ses affectations ; date future → `400`)              |
| POST                | `/teaching-hours/review`                                                               | validation             | `{ ids[], decision: validated\|rejected, note? }` (motif obligatoire pour un rejet) ; `409 HOURS_ALREADY_REVIEWED`                                 |
| GET                 | `/teacher-vacations` (`?teacherId&status&q`) · `/:id`                                  | vacations              | → `VacationDto` (référence, période, minutes, montant FCFA, détail par contrat, état)                                                              |
| POST                | `/teacher-vacations/preview` · `/teacher-vacations`                                    | validation             | `{ teacherId, periodStart, periodEnd }` → `VacationPreviewDto` · `VacationDto` validé ; `409 NOTHING_TO_PAY`, `409 HOURS_ALREADY_BILLED`           |
| POST                | `/teacher-vacations/:id/pay`                                                           | contrats               | `{ paymentReference, paidOn? }` ; `409 VACATION_CLOSED`                                                                                            |
| POST                | `/teacher-vacations/:id/cancel`                                                        | validation             | `{ reason }` ; libère les heures ; `409 VACATION_CLOSED`                                                                                           |

Événements émis : `teachers.assignment.changed`, `teachers.vacation.validated`, `teachers.vacation.paid`,
`teachers.vacation.cancelled`.

### Module 10 : emplois du temps, séances, réservations de salles

Permissions :

- lecture : `schedules.schedule.read`, filtrée par portée (enseignant : ses séances et ses classes ; étudiant et
  parent : la classe ; sinon `404`) ;
- écriture : `schedules.schedule.manage` ;
- forcer un avertissement : `schedules.conflict.override` ;
- marquer une séance faite : `schedules.session.complete` (enseignant : ses séances).

Les dates sont au format `AAAA-MM-JJ` et les heures `HH:MM`, dans le fuseau de l'établissement. Les réponses
contiennent aussi `startsAt` et `endsAt` en ISO UTC.

Erreurs de conflit (D-39) :

- `409 SCHEDULE_CONFLICT` : conflit bloquant, détail dans `details.conflicts` ;
- `409 SCHEDULE_WARNINGS` : avertissements, détail dans `details.conflicts` et `details.canOverride`. On renvoie la
  demande avec `overrideReason` ;
- `403` : forçage demandé sans le droit.

| Méthode      | Chemin                                                                                                     | Accès             | Corps / réponse                                                                                                                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET / POST   | `/schedules` (`?classId&academicYearId&includeArchived&q&sort`)                                            | lecture · gestion | → `ScheduleDto[]` paginés · `{ classId, academicPeriodId?, name?, notes? }` ; `409 SCHEDULE_EXISTS`, `409 CLASS_ARCHIVED`                                                                                       |
| GET / PATCH  | `/schedules/:id`                                                                                           | lecture · gestion | → `ScheduleDto` · `{ name?, notes? }`                                                                                                                                                                           |
| POST         | `/schedules/:id/archive`                                                                                   | gestion           | → `ScheduleDto` (n'accepte plus de séances)                                                                                                                                                                     |
| POST         | `/schedules/:id/series/check` · `/schedules/:id/series`                                                    | gestion           | `{ assignmentId, roomId?, weekday 1–7, startTime, endTime, fromDate?, untilDate?, interval 1–4, overrideReason? }` → `ScheduleCheckDto` · `ScheduleWriteResultDto` ; `409 EMPTY_SERIES`, `SERIES_TOO_LONG` (60) |
| POST         | `/schedules/:id/sessions/check` · `/schedules/:id/sessions`                                                | gestion           | `{ assignmentId, roomId?, date, startTime, endTime, topic?, overrideReason? }` (séance ponctuelle)                                                                                                              |
| POST         | `/schedule-series/:id/end`                                                                                 | gestion           | `{ fromDate, reason }` : annule les séances prévues à partir de la date                                                                                                                                         |
| GET          | `/schedule-sessions` (`?from&to&scheduleId&classId&teacherId&roomId&programId&studentId&includeCancelled`) | lecture           | → `ScheduleSessionDto[]` (92 jours au plus)                                                                                                                                                                     |
| GET          | `/schedule-sessions/export.ics` · `/schedule-sessions/export.pdf` (mêmes filtres)                          | lecture           | iCal (UTC) · PDF en liste                                                                                                                                                                                       |
| GET          | `/schedule-sessions/:id`                                                                                   | lecture           | → `ScheduleSessionDto` (avertissements forcés et motif compris)                                                                                                                                                 |
| POST / PATCH | `/schedule-sessions/:id/check` · `/schedule-sessions/:id`                                                  | gestion           | `{ date?, startTime?, endTime?, roomId?, assignmentId? (remplaçant : même classe et matière), topic?, overrideReason? }` ; devient une exception de sa série ; `409 SESSION_CLOSED`                             |
| POST         | `/schedule-sessions/:id/cancel`                                                                            | gestion           | `{ reason }` ; `409 SESSION_CLOSED`                                                                                                                                                                             |
| POST         | `/schedule-sessions/:id/complete`                                                                          | séance faite      | `{ topic? }` ; crée les heures « à valider » (module 09) ; `409 SESSION_NOT_STARTED`, `409 SESSION_CLOSED`                                                                                                      |
| GET / POST   | `/room-bookings` (`?roomId&from&includeCancelled&q`)                                                       | lecture · gestion | → `RoomBookingDto[]` paginés · `{ roomId, title, date, startTime, endTime, notes? }` ; `409 ROOM_BUSY`, `409 ROOM_ARCHIVED`                                                                                     |
| POST         | `/room-bookings/:id/cancel`                                                                                | gestion           | `{ reason }` ; `409 BOOKING_CANCELLED`                                                                                                                                                                          |

Événements émis : `schedule.changed` (création, déplacement, annulation, fin de série) et
`schedule.session_completed`.

### Module 11 : présences, pointage QR, justificatifs, seuils

Permissions :

- lecture : `attendance.record.read`, filtrée par portée (enseignant : ses séances ; étudiant et parent : leur
  dossier ; sinon `404`) ;
- appel : `attendance.record.take` (enseignant de la séance) ;
- surveillance et corrections : `attendance.record.correct` (D-43) ;
- justificatifs : `attendance.justification.submit` / `attendance.justification.review` ;
- réglages et seuils : `attendance.threshold.manage`.

Erreurs : `409 ATTENDANCE_TOO_EARLY` (plus de 30 min avant), `409 ATTENDANCE_LOCKED`, `409 SESSION_CANCELLED`,
`400 NOT_IN_CLASS`, `400 DUPLICATE_STUDENT`.

| Méthode             | Chemin                                                                                                 | Accès              | Corps / réponse                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------- |
| GET / PUT           | `/attendance/settings`                                                                                 | lecture · seuils   | `{ lockDelayHours, qrLateAfterMinutes }`                                                                             |
| GET / POST          | `/attendance/thresholds`                                                                               | lecture · seuils   | `{ programId?, maxAbsences?, maxAbsenceRate?, maxLates? }` (au moins un) ; `409 THRESHOLD_EXISTS`                    |
| PATCH / DELETE      | `/attendance/thresholds/:id`                                                                           | seuils             | mêmes champs                                                                                                         |
| GET                 | `/attendance/my-courses?date`                                                                          | appel              | → `AttendanceCourseDto[]` (séances de l'enseignant, état de l'appel)                                                 |
| GET                 | `/attendance/day?date&classId`                                                                         | correction         | → `AttendanceCourseDto[]` (toutes les séances : surveillance)                                                        |
| GET                 | `/attendance/sessions/:scheduleSessionId`                                                              | lecture            | → `AttendanceSheetDto` (liste de la classe, statuts, verrouillage, droits)                                           |
| PUT                 | `/attendance/sessions/:scheduleSessionId/records`                                                      | appel              | `{ records: [{ studentId, status, lateMinutes? }] }` → `AttendanceSheetDto`                                          |
| PUT                 | `/attendance/sessions/:scheduleSessionId/supervision`                                                  | correction         | idem, méthode `supervisor`                                                                                           |
| POST / GET / DELETE | `/attendance/sessions/:scheduleSessionId/qr`                                                           | appel              | ouvrir `{ minutes 1–60 (10) }` · jeton courant → `QrTokenDto { token, image, expiresAt, openUntil }` · fermer        |
| POST                | `/attendance/qr/scan`                                                                                  | lecture (étudiant) | `{ token }` → `QrScanResultDto` ; `409 QR_INVALID`, `QR_EXPIRED`, `QR_CLOSED`, `QR_ALREADY_USED`, `403 NOT_IN_CLASS` |
| POST                | `/attendance/records/:id/correct`                                                                      | correction         | `{ status, lateMinutes?, reason }` ; tracé                                                                           |
| GET                 | `/attendance/records/:id/corrections`                                                                  | lecture            | → `AttendanceCorrectionDto[]`                                                                                        |
| GET                 | `/attendance/stats` · `/attendance/stats/export` (`?groupBy&academicYearId&classId&subjectId&from&to`) | lecture            | → `AttendanceStatsRow[]` · Excel                                                                                     |
| GET                 | `/students/:id/attendance`                                                                             | lecture            | → `StudentAttendanceDto` (totaux, alertes, historique, justificatifs)                                                |
| GET / POST          | `/absence-justifications` (`?status&studentId&q`)                                                      | lecture · dépôt    | multipart `{ studentId, fromDate, toDate, reason, file? }` (PDF ou image)                                            |
| GET                 | `/absence-justifications/:id` · `/:id/file`                                                            | lecture            | → `JustificationDto` · pièce                                                                                         |
| POST                | `/absence-justifications/:id/review`                                                                   | examen             | `{ status: approved \| rejected, note? }` (note obligatoire si refus) ; `409 JUSTIFICATION_CLOSED`                   |

Événements émis : `attendance.taken`, `attendance.threshold_reached`, `attendance.justification_reviewed`.

### Module 12 : évaluations, notes, corrections, sessions d'examen

Permissions :

- lecture : `grades.grade.read`, filtrée par portée (enseignant : ses affectations ; étudiant et parent : évaluations
  validées de leur dossier ; sinon `404`) ;
- évaluations et barèmes : `grades.assessment.manage` (barèmes : droit complet, D-48) ;
- saisie : `grades.grade.enter`, réservée à l'enseignant affecté (D-51) ;
- validation et recalcul : `grades.grade.validate` ;
- corrections : `grades.correction.request` / `grades.correction.approve` (jamais son propre auteur, D-47) ;
- sessions d'examen : `grades.exam_session.manage`.

Erreurs : `409 NO_GRADING_RULE`, `UNKNOWN_COMPONENT`, `SCALE_IN_USE`, `SCALE_ARCHIVED`, `HAS_GRADES`,
`ASSESSMENT_NOT_DRAFT`, `ASSESSMENT_CLOSED`, `INVALID_STATUS`, `ENTRY_CLOSED`, `GRADES_LOCKED`, `NOT_ASSIGNED`,
`GRADE_NOT_LOCKED`, `CORRECTION_PENDING`, `SAME_GRADE`, `SELF_APPROVAL`, `CORRECTION_CLOSED`, `SESSION_CLOSED`,
`OUTSIDE_SESSION`, `OUTSIDE_YEAR`, `NO_PAPERS`, `NO_CANDIDATES` ; `400 INVALID_GRADE`, `IMPORT_FILE_INVALID`.

| Méthode               | Chemin                                                                                      | Accès                | Corps / réponse                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET / POST            | `/grade-scales` · PATCH `/grade-scales/:id`                                                 | lecture · gestion    | `{ name, kind: numeric \| levels, max?, isPercent?, levels?: [{ code, label, ratio \| null }], archived? }`              |
| GET                   | `/assessments` (`?classId&subjectId&status&type&mine&q`)                                    | lecture              | → `AssessmentDto[]` paginé                                                                                               |
| GET                   | `/assessments/components?classId`                                                           | lecture              | composantes de la règle applicable à la classe                                                                           |
| POST / PATCH / DELETE | `/assessments` · `/assessments/:id`                                                         | gestion              | `{ classId, subjectId, component, type, title, date, gradeScaleId, coefficient }` ; suppression : brouillon sans note    |
| GET                   | `/assessments/:id` · `/assessments/:id/sheet`                                               | lecture              | → `AssessmentDto` · `GradeSheetDto` (liste, notes, droits, statistiques)                                                 |
| POST                  | `/assessments/:id/open` · `/close` · `/validate`                                            | gestion · validation | changement de statut ; la validation verrouille et recalcule                                                             |
| PUT                   | `/assessments/:id/grades`                                                                   | saisie               | `{ grades: [{ studentId, state, value?, levelCode?, comment?, clear? }] }` → résultat par étudiant                       |
| GET / POST            | `/assessments/:id/grades/export` · `/grades/import`                                         | lecture · saisie     | modèle Excel (Matricule, Note, Commentaire ; ABS, DISP, niveaux) · multipart `file`                                      |
| GET                   | `/subject-averages` (`?classId&subjectId`)                                                  | lecture              | → `SubjectAverageDto[]` (règle et version)                                                                               |
| POST                  | `/subject-averages/recompute`                                                               | validation           | `{ classId, subjectId }`                                                                                                 |
| GET / POST            | `/grade-corrections` (`?status&classId`)                                                    | lecture · demande    | `{ gradeId, state, value?, levelCode?, reason }`                                                                         |
| POST                  | `/grade-corrections/:id/review`                                                             | approbation          | `{ status: approved \| rejected, note? }` (note obligatoire si refus)                                                    |
| GET / POST            | `/exam-sessions` · GET / PUT `/exam-sessions/:id`                                           | lecture · examens    | `{ name, kind: normal \| retake, academicYearId, academicPeriodId?, startDate, endDate, excludeUnpaid }`                 |
| POST                  | `/exam-sessions/:id/close`                                                                  | examens              | clôture                                                                                                                  |
| POST                  | `/exam-sessions/:id/papers` · PATCH `/exam-papers/:id`                                      | examens              | `{ classId, subjectId, component, gradeScaleId, coefficient, title?, date, startTime, endTime, roomId?, supervisorIds }` |
| POST / GET            | `/exam-sessions/:id/candidates/generate` · `/candidates`                                    | examens · lecture    | candidats depuis les classes des épreuves                                                                                |
| POST                  | `/exam-candidates/:id/exclude` · `/include`                                                 | examens              | `{ reason }` pour exclure                                                                                                |
| GET                   | `/exam-sessions/:id/convocations.pdf?candidateId` · `/exam-papers/:id/attendance-sheet.pdf` | lecture              | PDF                                                                                                                      |
| GET                   | `/students/:id/grades`                                                                      | lecture              | → `StudentGradesDto` (évaluations, moyennes de matière)                                                                  |

Événements émis : `grades.assessment_validated`, `grades.correction_approved`, `grades.averages_computed`.

### Module 13 : délibérations, relevés, attestations

Permissions : lecture `deliberations.deliberation.read` (enseignant : ses classes, sinon `404`) ; étapes, jury,
décisions et documents `deliberations.deliberation.manage` ; validation `deliberations.decision.validate` ;
publication `deliberations.results.publish` ; réouverture `deliberations.deliberation.reopen` ; résultats de
l'étudiant `grades.grade.read` (publiés seulement pour l'étudiant et le parent).

Erreurs : `409 DELIBERATION_EXISTS`, `NO_CURRICULUM`, `YEAR_CLOSED`, `INVALID_STATUS`, `GRADES_NOT_READY` (détails :
contrôle des notes), `JURY_INCOMPLETE`, `ONE_PRESIDENT`, `DECISIONS_PENDING`, `DELIBERATION_STARTED`,
`NOT_VALIDATED`, `NOT_ADMITTED`, `TOO_MANY` ; `400 REASON_REQUIRED`, `UNKNOWN_APPRECIATION`, `UNKNOWN_MENTION`.

| Méthode      | Chemin                                                         | Accès                                                  | Corps / réponse                                                                                             |
| ------------ | -------------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| GET / PUT    | `/deliberation-settings`                                       | lecture · gestion                                      | `{ mentions: [{ label, minAverage }], borderlineMargin, retakeEnabled, appreciations, bulletinTemplate }`   |
| GET / POST   | `/deliberations` (`?classId&academicYearId&status&q`)          | lecture · gestion                                      | `{ classId, kind: period \| year, periodIndex?, session: normal \| retake, title? }` → `DeliberationDetail` |
| GET / DELETE | `/deliberations/:id`                                           | lecture · gestion                                      | détail (contrôle, jury, droits, étapes) ; suppression avant la clôture de la saisie                         |
| POST         | `/deliberations/:id/advance` · `/back` · `/recompute`          | gestion                                                | étape suivante (avec ses contrôles) · précédente · recalcul (étape « moyennes calculées »)                  |
| PUT          | `/deliberations/:id/jury`                                      | gestion                                                | `{ meetingAt?, location?, members: [{ name, role, teacherId? }] }`                                          |
| GET          | `/deliberations/:id/sheet`                                     | lecture                                                | → `DeliberationSheetDto` (colonnes d'UE, résultats, mentions, appréciations)                                |
| POST         | `/deliberations/:id/validate` · `/publish`                     | validation · publication                               | verrouille · publie                                                                                         |
| POST         | `/deliberations/:id/reopen`                                    | réouverture                                            | `{ reason }` ; révoque les documents émis                                                                   |
| GET          | `/deliberations/:id/promotions?academicYearId`                 | gestion                                                | → `PromotionProposalDto[]`                                                                                  |
| POST · GET   | `/deliberations/:id/minutes` · `/minutes/file`                 | gestion                                                | PV émis (registre) · PDF                                                                                    |
| POST         | `/deliberations/:id/bulletins`                                 | gestion                                                | PDF des relevés de la classe (en-tête `X-Documents-Count`)                                                  |
| GET          | `/deliberations/:id/lists/admitted` · `/lists/others`          | lecture                                                | PDF                                                                                                         |
| PATCH        | `/deliberation-results/:id`                                    | gestion                                                | `{ decision, mention?, juryPoints?, reason?, appreciation?, observation? }`                                 |
| GET          | `/deliberation-results/:id/changes`                            | lecture                                                | historique des décisions                                                                                    |
| POST · GET   | `/deliberation-results/:id/documents/:kind` · `/file`          | gestion · résultats                                    | `kind` = `bulletin` \| `attestation` : émission · PDF (étudiant : résultat publié)                          |
| GET          | `/students/:id/results`                                        | résultats                                              | → `StudentResultDto[]`                                                                                      |
| GET · PUT    | `/unit-responsibles?classId` · `/unit-responsibles`            | `teachers.teacher.read` · `teachers.assignment.manage` | `{ classId, teachingUnitId, teacherId \| null }`                                                            |
| GET · POST   | `/unit-marks?classId&teachingUnitId` · `/unit-marks/recompute` | lecture notes · validation                             | notes d'UE calculées                                                                                        |

Événements émis : `deliberations.validated`, `results.published`, `deliberations.reopened`.

### Module 14 : finances — grilles, facturation, remises

Permissions : `finance.fee_structure.manage` (grilles, réglages, types de frais), `finance.invoice.read` (lecture ;
étudiant et parent : leurs factures émises seulement), `finance.invoice.create` (factures, tiers payeurs, exports),
`finance.invoice.cancel` (avoirs, annulations), `finance.discount.request`, `finance.discount.approve`. Montants en
FCFA entiers (nombres JSON).

Erreurs : `400 INSTALLMENTS_MISMATCH`, `LEVEL_MISMATCH`, `UNKNOWN_CATEGORY`, `FEE_TYPE_ARCHIVED`,
`FEE_TYPE_NOT_ON_INVOICE`, `DISCOUNT_ZERO`, `EXPORT_TOO_LARGE` ; `403 SELF_APPROVAL` ; `409 INVOICE_LOCKED`,
`INVOICE_NOT_EDITABLE`, `INVOICE_HAS_DISCOUNTS`, `ALREADY_ISSUED`, `INVOICE_EMPTY`, `ALREADY_INVOICED`,
`NO_FEE_STRUCTURE`, `NOTHING_TO_CREDIT`, `CREDIT_EXCEEDS_BALANCE`, `INVOICE_HAS_PAYMENTS`, `ALREADY_CANCELLED`,
`CREDIT_NOTE_FINAL`, `INVOICE_NOT_DISCOUNTABLE`, `DISCOUNT_EXCEEDS_BALANCE`, `DISCOUNT_DECIDED`, `FEE_TYPE_EXISTS`.

| Méthode     | Chemin                                                               | Accès                | Corps / réponse                                                                                                             |
| ----------- | -------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| GET / PUT   | `/finance/settings`                                                  | lecture · grilles    | `{ discountApprovalThreshold, autoInvoice, autoIssue, studentCategories, paymentTermDays, invoiceFooter }`                  |
| GET / POST  | `/finance/fee-types` · PATCH `/finance/fee-types/:id`                | lecture · grilles    | `{ name, category, archived? }` (types usuels créés d'office)                                                               |
| GET / POST  | `/finance/fee-structures` (`?academicYearId&programId&q`)            | création · grilles   | `{ academicYearId, name, programId?, levelId?, studentCategory?, enrollmentTypes, active, items, plans }`                   |
| GET/PUT/DEL | `/finance/fee-structures/:id`                                        | création · grilles   | `items: [{ feeTypeId, label, amount, inInstallments }]`, `plans: [{ name, isDefault, steps: [{ label, dueDate, share }] }]` |
| GET / POST  | `/finance/third-parties` · PUT `/finance/third-parties/:id`          | création             | `{ name, kind, contactName?, email?, phone?, address?, archived? }`                                                         |
| GET / POST  | `/invoices` (`?status&kind&studentId&academicYearId&thirdPartyId&q`) | lecture · création   | `{ studentId, enrollmentId?, academicYearId?, thirdPartyId?, label?, notes?, lines, installments?, issue }`                 |
| GET         | `/invoices/export` · `/invoices/export.pdf`                          | création             | liste filtrée en Excel · PDF                                                                                                |
| POST        | `/invoices/from-structure`                                           | création             | `{ enrollmentId, structureId?, planId?, issue }` → facture selon la grille                                                  |
| GET / PUT   | `/invoices/:id`                                                      | lecture · création   | `InvoiceDetail` ; modification d'un brouillon                                                                               |
| GET         | `/invoices/:id/pdf`                                                  | lecture              | PDF de la facture ou de l'avoir                                                                                             |
| POST        | `/invoices/:id/issue`                                                | création             | émission (numéro définitif)                                                                                                 |
| POST        | `/invoices/:id/credit-notes` · `/invoices/:id/cancel`                | annulation           | `{ amount, reason }` → avoir · `{ reason }`                                                                                 |
| GET / POST  | `/discounts` (`?status&kind&studentId&q`)                            | demande              | multipart : `invoiceId, kind, mode, rate? \| amount?, feeTypeId?, thirdPartyId?, label?, justification, file?`              |
| GET         | `/discounts/:id` · `/discounts/:id/file`                             | demande              | `DiscountDto` · justificatif                                                                                                |
| POST        | `/discounts/:id/approve` · `/reject` · `/cancel`                     | validation · demande | `{ note }` (obligatoire pour refuser ou annuler)                                                                            |
| GET         | `/students/:id/finances`                                             | lecture              | → `StudentFinanceDto` (soldes, factures, échéances, remises)                                                                |

Événements consommés : `students.enrollment_created` (facturation automatique). Émis : `finance.invoice_issued`,
`finance.invoice_cancelled`, `finance.credit_note_issued`.

### Module 15 : finances — paiements, caisse, impayés, remboursements, paiement en ligne

Permissions : `finance.payment.read` / `create` / `cancel` / `pay_online`, `finance.refund.request` / `approve`,
`finance.cash.operate` / `supervise`, `finance.debt.read`, `finance.reminder.send`, `finance.report.read`. Montants en
FCFA entiers.

Erreurs : `400 VALIDATION_FAILED`, `EXPORT_TOO_LARGE` ; `401 INVALID_SIGNATURE` (webhook) ; `403 SELF_APPROVAL`,
`NOT_YOUR_CASH` ; `409 ALLOCATION_EXCEEDS_BALANCE`, `ALLOCATION_EXCEEDS_PAYMENT`, `INVOICE_NOT_PAYABLE`,
`NOTHING_TO_PAY`, `PAYMENT_CANCELLED`, `ALREADY_CANCELLED`, `PAYMENT_HAS_REFUNDS`, `CASH_SESSION_REQUIRED`,
`CASH_SESSION_OPEN`, `CASH_SESSION_CLOSED`, `CASH_INSUFFICIENT`, `REFUND_EXCEEDS_CREDIT`, `REFUND_STATE`,
`METHOD_DISABLED`, `DUPLICATE_LABEL`, `DUPLICATE_NAME`, `RECEIPT_UNAVAILABLE`, `DUPLICATE_TRANSACTION`,
`ALREADY_REVIEWED` ; `415 FILE_TYPE_NOT_ALLOWED` (capture) ; `502 PROVIDER_ERROR` ;
`503 PROVIDER_UNAVAILABLE`.

| Méthode      | Chemin                                                                                                      | Accès                 | Corps / réponse                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| GET          | `/finance/payment-methods` · `/finance/payment-methods/providers`                                           | lecture               | modes (système créés d'office) · état des opérateurs en ligne                                   |
| POST / PATCH | `/finance/payment-methods` · `/finance/payment-methods/:id`                                                 | grilles               | `{ label, requiresReference, active, instructions? }` (consignes montrées à l'étudiant, D-91)   |
| GET / POST   | `/payments` (`?status&channel&methodId&studentId&invoiceId&from&to&withCredit&q`)                           | lecture · création    | `{ studentId, methodId, amount, paidOn, externalReference?, payerName?, notes?, allocations? }` |
| GET          | `/payments/export` · `/payments/export.pdf`                                                                 | lecture               | liste filtrée en Excel · PDF                                                                    |
| GET          | `/payments/:id` · `/payments/:id/receipt`                                                                   | lecture               | `PaymentDetail` · reçu PDF (régénéré s'il manque)                                               |
| POST         | `/payments/:id/cancel` · `/payments/:id/allocations`                                                        | annulation · création | `{ reason }` · `{ invoiceId, amount }` (affecter le trop-perçu)                                 |
| GET / POST   | `/refunds` (`?status&studentId&q`) · GET `/refunds/:id`                                                     | demande               | `{ paymentId, amount, reason }`                                                                 |
| POST         | `/refunds/:id/approve` · `/reject`                                                                          | validation            | `{ note? }` · `{ note }`                                                                        |
| POST         | `/refunds/:id/pay` · `/cancel`                                                                              | demande               | `{ methodId, payoutReference? }` · `{ note }`                                                   |
| GET          | `/cash/registers` · `/cash/registers/all`                                                                   | caisse · supervision  | caisses et session ouverte                                                                      |
| POST / PATCH | `/cash/registers` · `/cash/registers/:id`                                                                   | supervision           | `{ name, campusId?, archived? }`                                                                |
| GET          | `/cash/sessions/current` · `/cash/sessions/mine` · `/cash/sessions`                                         | caisse · supervision  | session ouverte du caissier (vide sinon) · ses sessions · toutes                                |
| POST         | `/cash/sessions` · `/cash/sessions/:id/expenses` · `/cash/sessions/:id/close`                               | caisse                | `{ registerId, openingFloat }` · `{ amount, label, category? }` · `{ countedAmount, note? }`    |
| GET          | `/cash/sessions/:id` · `/cash/sessions/:id/journal.pdf`                                                     | caisse                | détail et mouvements · journal PDF                                                              |
| GET          | `/cash/supervision/sessions/:id` · `.../journal.pdf`                                                        | supervision           | idem, toutes les sessions                                                                       |
| GET          | `/finance/debtors` (`?overdueOnly&minDaysLate&programId&academicYearId&q&sort`) · `/finance/debtors/export` | impayés               | `DebtorDto` (tri `-daysLate`, `balance`, `overdueAmount`, `studentName`)                        |
| GET / POST   | `/finance/reminders` (`?studentId&kind`)                                                                    | impayés · relance     | `{ studentIds, message? }` → `{ sent, skipped }`                                                |
| GET          | `/finance/reports/summary` (`?from&to&academicYearId&granularity`) · `/export` · `.pdf`                     | tableaux              | `FinanceReportDto`                                                                              |
| POST         | `/invoices/:id/pay-online`                                                                                  | paiement en ligne     | `{ provider, amount? }` → `PaymentIntentDto` avec `checkoutUrl`                                 |
| GET          | `/payment-intents/:id`                                                                                      | lecture               | état (interroge l'opérateur tant qu'il est en attente)                                          |
| POST         | `/public/payments/webhooks/:provider`                                                                       | public (signé)        | webhook de l'opérateur ; 120 appels/min                                                         |
| GET          | `/payment-declarations/methods`                                                                             | paiement en ligne     | modes Mobile Money actifs et leurs consignes (D-91)                                             |
| POST         | `/invoices/:id/payment-declarations`                                                                        | paiement en ligne     | multipart `methodId, amount, paidOn, transactionReference, payerPhone?, note?, file` (capture)  |
| GET          | `/payment-declarations` (`?status&invoiceId&studentId&q`) · `/payment-declarations/:id`                     | lecture               | `PaymentDeclarationDto` ; la liste ajoute `pending` (à vérifier) pour le service financier      |
| GET          | `/payment-declarations/:id/proof`                                                                           | lecture               | capture d'écran (servie après contrôle des droits)                                              |
| POST         | `/payment-declarations/:id/approve` · `/payment-declarations/:id/reject`                                    | création              | `{ amount? }` → paiement `declared` et reçu · `{ reason }`                                      |

Émis : `finance.payment_received`, `finance.payment_cancelled`, `finance.invoice_paid`, `finance.payment_overdue`,
`finance.refund_paid`.

### Module 16 : communication et notifications

Permissions : `communication.template.manage`, `communication.announcement.publish`, `communication.message.send`,
`communication.delivery_log.read` ; « connecté » = tout membre de l'établissement.

Erreurs : `400 VALIDATION_FAILED`, `UNKNOWN_TEMPLATE_VARIABLES`, `MANDATORY_CHANNEL` ; `403 FORBIDDEN` (annonce hors
de ses classes), `CONTACT_NOT_ALLOWED` ; `409 DELIVERY_NOT_RETRYABLE`, `ALREADY_WITHDRAWN`.

| Méthode      | Chemin                                                                  | Accès       | Corps / réponse                                                                    |
| ------------ | ----------------------------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------- |
| GET          | `/communication/events`                                                 | modèles     | événements, variables, modèle de chaque canal (`customized`)                       |
| PUT / DELETE | `/communication/templates/:eventKey/:channel`                           | modèles     | `{ subject?, body, active }` · retour au modèle par défaut                         |
| POST         | `/communication/templates/:eventKey/:channel/preview`                   | modèles     | `{ subject?, body }` → `{ subject, body, unknown }`                                |
| GET / PUT    | `/communication/settings`                                               | modèles     | `{ signature?, includeLogo }` ; réponse avec l'état des canaux                     |
| GET / PUT    | `/communication/preferences`                                            | connecté    | `{ preferences: [{ eventKey, channel, enabled }] }`                                |
| GET / POST   | `/communication/site-announcements`                                     | site        | bandeau du site (D-92) : `{ text, href?, startsOn?, endsOn?, position?, active? }` |
| PUT / DELETE | `/communication/site-announcements/:id`                                 | site        | modification · suppression (tracée), 204                                           |
| GET          | `/public/site/:slug/announcements`                                      | public      | annonces visibles aujourd'hui `[{ text, href }]` ; module désactivé → `[]`         |
| GET          | `/communication/deliveries` (`?status&channel&eventKey&from&to&q`)      | journal     | `DeliveryDto` paginés                                                              |
| POST         | `/communication/deliveries/:id/retry`                                   | journal     | remet en file un envoi en échec ou non envoyé                                      |
| GET          | `/communication/announcements` · `/communication/announcements/:id`     | connecté    | annonces reçues · détail (marquée lue)                                             |
| GET          | `/communication/announcements/manage` · `/announcements/targets`        | publication | annonces publiées (les siennes en 🎯) · portées autorisées                         |
| POST         | `/communication/announcements` · `/announcements/:id/withdraw`          | publication | `{ title, body, scope, scopeId?, audience, channels }` · `{ reason }`              |
| GET          | `/communication/contacts?q=`                                            | messagerie  | contacts autorisés                                                                 |
| GET / POST   | `/communication/conversations` · GET `/communication/conversations/:id` | messagerie  | `{ subject, participantIds, body }` ; ouverture = lecture                          |
| POST         | `/communication/conversations/:id/messages`                             | messagerie  | `{ body }`                                                                         |
| GET          | `/communication/summary` · `/notifications/stream` (SSE)                | connecté    | messages et annonces non lus · flux de la cloche                                   |

Consommés : `students.enrollment_created`, `finance.payment_received`, `finance.payment_overdue`,
`grades.assessment_validated`, `results.published`, `attendance.taken`, `attendance.threshold_reached`,
`schedule.changed`, `documents.request_ready` (nouveau, émis à la validation d'une demande de document). Les relances
financières et le suivi de candidature passent par le module.

### Module 17 : portails

Permissions : « connecté » = tout membre ; `institution.settings.read` / `update` (réglages) ;
`students.student.update_self` (étudiant) ; `academics.material.read` / `publish`.

Erreurs : `400 VALIDATION_ERROR` (classe ou matière inconnue, champ non modifiable) ; `403 PRIVACY_NOT_ALLOWED`
(mineur ou réglage fermé), `NOT_ASSIGNED` (classe ou matière hors de ses affectations), `NOT_AUTHOR` ;
`404` (support ou lien hors portée) ; `413 FILE_TOO_LARGE`, `415 FILE_TYPE_NOT_ALLOWED`.

| Méthode      | Chemin                                                 | Accès          | Corps / réponse                                                                                                                |
| ------------ | ------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| GET          | `/portal/me`                                           | connecté       | `{ portals, staff, student, children (avec droits), teacher }`                                                                 |
| GET / PUT    | `/portal/settings`                                     | réglages       | `{ adultPrivacy, majorityAge }`                                                                                                |
| GET / PATCH  | `/portal/profile`                                      | update_self    | coordonnées, tuteurs et `canRestrictGuardians` · `{ address?, phone?, email?, emergencyContactName?, emergencyContactPhone? }` |
| PATCH        | `/portal/profile/guardians/:linkId`                    | update_self    | `{ results?, attendance?, finance? }` (étudiant majeur, D-76)                                                                  |
| GET / POST   | `/course-materials` (`?classId&subjectId&q`)           | read · publish | supports visibles · multipart `classId, subjectId?, title, description?, file`                                                 |
| GET / DELETE | `/course-materials/:id` · `/course-materials/:id/file` | read · publish | détail · fichier (pièce jointe) · retrait (auteur ou droit complet)                                                            |

Les écrans des portails utilisent par ailleurs les routes des modules 07 à 16 (notes, résultats et relevés, présences
et justificatifs, finances et paiement en ligne, documents, séances, appel, saisie des notes, messagerie), qui
appliquent les droits des liens tuteurs (D-75).

### Module 18 : reporting et tableau de bord

Permissions : `reporting.admin.read`, `reporting.academic.read`, `reporting.finance.read` (une par rapport),
`reporting.export.run` (exports). Chaque indicateur porte sa propre permission (celle de son module) : il est absent
de la réponse si l'utilisateur ne l'a pas ou si son module est désactivé. Filtres communs : `academicYearId`,
`campusId`, `programId`, `levelId`, `from`, `to` (`YYYY-MM-DD`), `refresh=1` (ignore le cache, D-80).

Erreurs : `400 VALIDATION_ERROR` (période inversée, niveau d'une autre formation, carte inconnue ou non autorisée) ;
`403` (aucun indicateur visible pour ce rapport) ; `404` (année, campus, formation ou niveau hors établissement).

| Méthode      | Chemin                                         | Accès            | Corps / réponse                                                                          |
| ------------ | ---------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------- |
| GET          | `/reporting/indicators`                        | connecté         | catalogue des indicateurs visibles (`IndicatorDefinitionDto[]`)                          |
| GET          | `/reporting/reports/:category`                 | rapport          | `ReportDto` : périmètre et valeurs (avec l'année précédente et les filtres ignorés)      |
| GET          | `/reporting/reports/:category/export/:format`  | rapport + export | `xlsx` (une feuille par tableau) ou `pdf`                                                |
| GET          | `/reporting/compare` (`?category&years=a,b,…`) | rapport          | `CompareDto` : 2 à 6 années, indicateurs chiffrés                                        |
| GET          | `/reporting/compare/export/:format`            | rapport + export | `xlsx` ou `pdf`                                                                          |
| GET          | `/dashboard` (`?refresh=1`)                    | connecté         | `DashboardDto` : cartes de l'utilisateur, cartes disponibles, `customized`               |
| PUT / DELETE | `/dashboard/layout`                            | connecté         | `{ widgets: string[] }` (40 au plus, uniques, autorisées) · retour aux cartes par défaut |

### Module 19 : console du Super Admin (plateforme)

Routes hors établissement, réservées au Super Admin (permissions `platform.*`, MFA obligatoire). Un utilisateur
d'établissement, même directeur, reçoit `403`. Prix en FCFA entiers ; limite `null` = illimité.

Erreurs : `400 VALIDATION_ERROR`, `INVALID_NAME`, `UNKNOWN_MODULE` ; `404` (établissement, offre, module) ;
`409 INSTITUTION_EXISTS`, `PLAN_CODE_EXISTS`, `SUBSCRIPTION_CLOSED`, `PAYMENT_CANCELLED`,
`MODULE_REQUIRED_BY_OTHERS`, `MODULE_DEPENDENCY_DISABLED`, `MODULE_NOT_IN_PLAN`. Côté établissement :
`403 PLAN_LIMIT_REACHED` (détails `kind`, `limit`, `used`) et `403 MODULE_DISABLED` pour un module hors offre.

| Méthode          | Chemin                                                               | Permission                          | Corps / réponse                                                                                  |
| ---------------- | -------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| GET              | `/platform/stats`                                                    | `platform.stats.read`               | `PlatformStatsDto` : volumes agrégés, abonnements, santé (aucun contenu)                         |
| GET              | `/platform/security-logs` (`?q&page&pageSize`)                       | `platform.security_log.read`        | opérations hors établissement (action, auteur, IP), sans avant / après                           |
| GET / POST       | `/platform/institutions` (`?status&q`)                               | `stats.read` · `institution.create` | liste avec consommation · `{ name, directorEmail, planId? }` → `{ id, invitationSent }`          |
| GET / PATCH      | `/platform/institutions/:id`                                         | `stats.read` · `institution.update` | `PlatformInstitutionDetail` · `{ name }`                                                         |
| POST             | `/platform/institutions/:id/director-invitations`                    | `institution.create`                | `{ email }`                                                                                      |
| POST             | `/platform/institutions/:id/suspend` · `/reactivate`                 | `institution.suspend`               | `{ reason }` · —                                                                                 |
| PATCH            | `/platform/institutions/:id/modules/:code`                           | `module.manage`                     | `{ enabled }` (dépendances contrôlées, données conservées)                                       |
| GET / PATCH      | `/platform/modules` · `/platform/modules/:code`                      | `module.manage`                     | registre · `{ status: available \| maintenance }`                                                |
| GET / POST / PUT | `/platform/plans` · `/platform/plans/:id`                            | `plan.manage`                       | `PlanDto[]` · `{ code, name, description?, monthlyPrice, yearlyPrice, max*, modules, isActive }` |
| POST / PATCH     | `/platform/institutions/:id/subscriptions` · `.../:subscriptionId`   | `subscription.manage`               | `{ planId, status, startsOn, endsOn?, extraModules, notes? }` · champs modifiables               |
| POST             | `/platform/institutions/:id/subscriptions/:subscriptionId/payments`  | `subscription.manage`               | `{ amount, paidOn, method, externalRef?, periodStart?, periodEnd? }` → référence                 |
| POST             | `/platform/institutions/:id/subscription-payments/:paymentId/cancel` | `subscription.manage`               | `{ reason }` (jamais de suppression)                                                             |
| POST             | `/platform/exceptional-access`                                       | `exceptional_access.request`        | `{ institutionId, reason, durationMinutes ≤ 480 }` (module 01)                                   |
| GET / POST       | `/exceptional-access` · `/exceptional-access/:id/revoke`             | `exceptional_access.review`         | accès à l'établissement courant (direction) · révocation                                         |

### Module 23a : ressources humaines

Fiches du personnel, contrats, absences, dossier RH, congés et rémunérations du mois (D-93). Les fichiers (contrat
signé, justificatif, pièce du dossier) sont envoyés en multipart (champ `file`, PDF ou image, 10 Mo) et servis par
l'API après contrôle des droits. `grossSalary` vaut `null` sans `hr.payroll.manage`.

Erreurs : `400 VALIDATION_ERROR`, `INVALID_DATE`, `DOCUMENT_REQUIRED`, `NO_WORKING_DAY`, `EMPLOYEE_NOT_ACTIVE`,
`PAYROLL_EMPTY` ; `403 NO_EMPLOYEE_PROFILE`, `SELF_APPROVAL` ; `404` ; `409 DUPLICATE_POSITION`,
`ACCOUNT_ALREADY_LINKED`, `CONTRACT_OVERLAP`, `DUPLICATE_LEAVE_TYPE`, `DUPLICATE_HOLIDAY`, `LEAVE_OVERLAP`,
`INSUFFICIENT_BALANCE` (détails `year`, `remaining`, `asked`), `LEAVE_ALREADY_DECIDED`, `LEAVE_NOT_CANCELLABLE`,
`PAYROLL_CLOSED`.

| Méthode          | Chemin                                                                  | Permission           | Corps / réponse                                                                       |
| ---------------- | ----------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------- |
| GET              | `/hr/options`                                                           | `hr.employee.manage` | départements, comptes membres, enseignants (choix du formulaire)                      |
| GET / POST       | `/hr/positions` · PUT `/hr/positions/:id`                               | `read` · `manage`    | `{ title, departmentId?, description?, archived? }`                                   |
| GET / POST       | `/hr/employees` (`?q&status&positionId&departmentId&page&sort`)         | `read` · `manage`    | liste paginée · `EmployeeInput` → `EmployeeDetailDto` (matricule `EMP-`)              |
| GET              | `/hr/employees/export`                                                  | `hr.employee.read`   | Excel de la liste filtrée                                                             |
| GET / PUT        | `/hr/employees/:id`                                                     | `read` · `manage`    | fiche complète (contrats, absences, dossier, soldes, congés, `can`)                   |
| POST             | `/hr/employees/:id/status`                                              | `hr.employee.manage` | `{ status, date?, reason }` (sortie : date obligatoire)                               |
| POST / PUT / DEL | `/hr/employees/:id/contracts` · `.../:contractId`                       | `hr.employee.manage` | `{ type, startDate, endDate?, grossSalary?, weeklyHours?, reference?, notes? }`       |
| POST / GET       | `/hr/employees/:id/contracts/:contractId/file`                          | `manage` · `read`    | contrat signé (multipart) · fichier                                                   |
| POST / DEL / GET | `/hr/employees/:id/absences` · `.../:absenceId` · `.../:absenceId/file` | `manage` · `read`    | multipart `{ startDate, endDate, justified, reason, file? }`                          |
| POST / DEL / GET | `/hr/employees/:id/documents` · `.../:documentId` · `.../file`          | `manage` · `read`    | multipart `{ category, title, file }`                                                 |
| GET / POST / PUT | `/hr/leave-types` · `/hr/leave-types/:id`                               | `request` · `manage` | `{ code, name, annualDays?, paid, requiresDocument, archived? }`                      |
| GET / POST / DEL | `/hr/holidays?year=` · `/hr/holidays/:id`                               | `request` · `manage` | `{ date, name }`                                                                      |
| POST             | `/hr/holidays/prefill`                                                  | `hr.employee.manage` | `{ year }` : fêtes à date fixe                                                        |
| GET              | `/hr/leaves` (`?status&employeeId&from&to&q`)                           | `hr.leave.approve`   | demandes de l'établissement                                                           |
| GET              | `/hr/leaves/mine` · `/hr/leaves/preview?startDate&endDate`              | `hr.leave.request`   | soldes, demandes, types · `{ days, holidays }`                                        |
| POST             | `/hr/leaves`                                                            | `hr.leave.request`   | multipart `{ leaveTypeId, startDate, endDate, reason?, file? }` (fiche de l'appelant) |
| POST             | `/hr/leaves/:id/decision`                                               | `hr.leave.approve`   | `{ decision: approved \| rejected, note? }` (jamais sa propre demande)                |
| POST / GET       | `/hr/leaves/:id/cancel` · `/hr/leaves/:id/file`                         | `hr.leave.request`   | annulation · justificatif (l'employé ou les RH)                                       |
| GET              | `/hr/payroll/:period` (`AAAA-MM`)                                       | `hr.payroll.manage`  | `PayrollPeriodDto` (éléments par employé, totaux, clôture)                            |
| POST             | `/hr/payroll/:period/prepare` · `/items` · `/close`                     | `hr.payroll.manage`  | salaires des contrats · `{ employeeId, kind, label, amount }` · clôture               |
| DELETE           | `/hr/payroll/items/:id`                                                 | `hr.payroll.manage`  | retrait d'un élément (mois ouvert)                                                    |
| GET              | `/hr/payroll/:period/export`                                            | `hr.payroll.export`  | Excel (synthèse, détail)                                                              |

### Module 23b : infrastructures et équipements

Bâtiments (module 02), inventaire du matériel, maintenance et incidents (D-94). La photo d'un incident est envoyée en
multipart (champ `file`, image ou PDF, 10 Mo) et servie par l'API au déclarant et à la logistique. Montants en FCFA
entiers.

Erreurs : `400 VALIDATION_ERROR` ; `403` ; `404` (y compris un incident d'un autre déclarant) ; `409
BUILDING_NAME_TAKEN`, `BUILDING_IN_USE`, `BUILDING_CAMPUS_MISMATCH`, `BUILDING_ARCHIVED`, `EQUIPMENT_DISPOSED`,
`MAINTENANCE_CLOSED`, `INCIDENT_CLOSED`.

| Méthode      | Chemin                                                                             | Permission                    | Corps / réponse                                                                                          |
| ------------ | ---------------------------------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| GET          | `/buildings` (`?campusId&includeArchived&q`)                                       | `institution.settings.read`   | `BuildingDto[]` (salles rattachées)                                                                      |
| POST / PATCH | `/buildings` · `/buildings/:id`                                                    | `institution.room.manage`     | `{ campusId, name, floors, description? }` (renommage reporté sur les salles)                            |
| POST / DEL   | `/buildings/:id/archive` · `/restore` · DELETE `/buildings/:id`                    | `institution.room.manage`     | archivage, restauration, suppression (refusée avec des salles)                                           |
| POST / PATCH | `/rooms` · `/rooms/:id` (module 02)                                                | `institution.room.manage`     | en plus : `{ buildingId?, floor? }` (bâtiment du même campus)                                            |
| GET          | `/facilities/options` · `/facilities/equipment-lookup?roomId=`                     | `facilities.incident.report`  | campus, salles, comptes (logistique seulement) · matériel d'une salle                                    |
| GET          | `/facilities/overview`                                                             | `facilities.equipment.manage` | `FacilitiesOverviewDto`                                                                                  |
| GET / POST   | `/facilities/equipment` (`?q&status&category&campusId&roomId&warrantyEnding&sort`) | `facilities.equipment.manage` | liste paginée (sans le réformé par défaut) · `EquipmentInput` → numéro `INV-`                            |
| GET          | `/facilities/equipment/export`                                                     | `facilities.equipment.manage` | Excel de la liste filtrée                                                                                |
| GET / PUT    | `/facilities/equipment/:id`                                                        | `facilities.equipment.manage` | fiche, historique, interventions, incidents · modification (refusée si réformé)                          |
| POST         | `/facilities/equipment/:id/status`                                                 | `facilities.equipment.manage` | `{ status, condition?, date?, note? }` (réforme : date et motif)                                         |
| GET / POST   | `/facilities/maintenance` (`?status&equipmentId&overdue&q`)                        | `facilities.equipment.manage` | liste paginée · `{ equipmentId? \| roomId?, incidentId?, kind, title, scheduledOn, provider?, cost? }`   |
| POST         | `/facilities/maintenance/:id/close`                                                | `facilities.equipment.manage` | `{ status: done \| cancelled, completedOn?, cost?, report?, equipmentStatus? }`                          |
| GET          | `/facilities/incidents` (`?state=open&status&priority&q`)                          | `facilities.equipment.manage` | incidents de l'établissement                                                                             |
| GET / POST   | `/facilities/incidents/mine` · `/facilities/incidents`                             | `facilities.incident.report`  | ses signalements · multipart `{ title, description, priority, campusId?, roomId?, equipmentId?, file? }` |
| GET          | `/facilities/incidents/:id` · `/facilities/incidents/:id/file`                     | `facilities.incident.report`  | détail et photo (déclarant ou logistique)                                                                |
| PUT          | `/facilities/incidents/:id`                                                        | `facilities.equipment.manage` | `{ status, priority?, resolution? }` (clôture : réponse obligatoire, déclarant prévenu)                  |

### Module 23c : anciens étudiants

Diplômés, espace anciens, offres d'emploi et de stage, annuaire et insertion (D-95). Le profil d'un ancien est
déclaratif et volontaire : rien n'est enregistré sans `consent: true`, et le retrait efface ses données
professionnelles. Les statistiques ne donnent que des totaux, masqués sous 5 réponses.

Erreurs : `400 VALIDATION_ERROR` (dont un fichier d'import mal formé) ; `403`, `NOT_ALUMNI` (compte sans diplôme
enregistré), `DIRECTORY_OPT_IN_REQUIRED` (ancien qui ne figure pas lui-même dans l'annuaire) ; `404` ; `409
RECORD_NOT_REMOVABLE`, `OFFER_CLOSED`, `OFFER_ALREADY_PUBLISHED`, `OFFER_EXPIRED`, `OFFER_NOT_PUBLISHED`.

| Méthode        | Chemin                                                                  | Permission                   | Corps / réponse                                                                                                                      |
| -------------- | ----------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| GET            | `/alumni/overview`                                                      | `alumni.offer.manage`        | `AlumniOverviewDto` (« à diplômer » compté seulement avec `alumni.graduate.manage`)                                                  |
| GET            | `/alumni/candidates`                                                    | `alumni.graduate.manage`     | `GraduationCandidateDto[]` : admis du dernier niveau (délibération publiée) et dossiers « diplômé »                                  |
| POST           | `/alumni/candidates/confirm`                                            | `alumni.graduate.manage`     | `{ items: [{ studentId, programId }] }` (1 à 500) → `{ graduated, skipped[] }`                                                       |
| GET            | `/alumni/records` (`?q&programId&year&source&sort`) · `/records/export` | `alumni.graduate.manage`     | liste paginée `AlumniRecordDto` · Excel                                                                                              |
| GET / POST     | `/alumni/records/import/template` · `/alumni/records/import`            | `alumni.graduate.manage`     | modèle Excel · multipart `file` (xlsx ou csv, 5 Mo) → `{ created, duplicates, errors[] }`                                            |
| PATCH / DELETE | `/alumni/records/:id`                                                   | `alumni.graduate.manage`     | `{ email?, phone?, mention? }` · suppression (fiches importées seulement)                                                            |
| GET            | `/alumni/stats` · `/alumni/stats/export`                                | `alumni.stats.read`          | `AlumniStatsDto` (par formation et promotion, totaux) · Excel                                                                        |
| GET            | `/alumni/directory` (`?q&programId&year&situation`)                     | `alumni.directory.read`      | liste paginée des anciens qui ont accepté d'y figurer                                                                                |
| GET / POST     | `/alumni/offers` (`?q&status&kind`)                                     | `alumni.offer.manage`        | liste paginée · `{ kind, title, organization, location?, description, programId?, contactEmail?, applyUrl?, closesOn? }` (brouillon) |
| PUT            | `/alumni/offers/:id`                                                    | `alumni.offer.manage`        | modification (refusée si close)                                                                                                      |
| POST           | `/alumni/offers/:id/publish` · `/alumni/offers/:id/close`               | `alumni.offer.manage`        | publication (`alumni.offer_published`, anciens qui acceptent les offres) · clôture                                                   |
| GET            | `/alumni/me`                                                            | `alumni.profile.update_self` | `MyAlumniDto` : ses diplômes et son profil                                                                                           |
| PUT / DELETE   | `/alumni/me/profile`                                                    | `alumni.profile.update_self` | `AlumniProfileInput` (consentement obligatoire) · retrait du consentement (efface)                                                   |
| GET            | `/alumni/me/offers`                                                     | `alumni.profile.update_self` | offres publiées, non échues, pour toutes les formations ou les siennes                                                               |

<!-- Les modules suivants ajoutent ici leurs routes : méthode, chemin, permission requise, corps, réponses. -->

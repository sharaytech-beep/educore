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

<!-- Les modules suivants ajoutent ici leurs routes : méthode, chemin, permission requise, corps, réponses. -->

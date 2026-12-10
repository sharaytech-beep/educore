# Module 00 — Initialisation du monorepo et de l'infrastructure

## Ce que contient le module

| Élément                                    | Emplacement                                                                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Monorepo pnpm + Turborepo                  | `package.json`, `pnpm-workspace.yaml`, `turbo.json`                                                                                                                            |
| Configuration TypeScript partagée (strict) | `packages/tsconfig` (`base`, `library`, `nestjs`, `nextjs`)                                                                                                                    |
| ESLint partagé (flat config) + Prettier    | `packages/eslint-config`, `.prettierrc.json`                                                                                                                                   |
| API NestJS (`/api/v1`)                     | `apps/api` : configuration validée par Zod, filtre d'erreurs global, logs pino, helmet, `/health`                                                                              |
| Site Next.js                               | `apps/web` : App Router, Tailwind 4 (palette EDUCORE), shadcn/ui configuré, police Inter                                                                                       |
| Prisma                                     | `packages/database` : schéma vide prêt, client, scripts `db:*`, seed de développement                                                                                          |
| Paquets partagés                           | `packages/shared` (argent FCFA, dates), `packages/validation` (pagination, format d'erreur), `packages/permissions` (format des codes, rôles par défaut), `packages/ui` (`cn`) |
| Tests                                      | Vitest (paquets et API), Supertest (API), Playwright (`tests/e2e`)                                                                                                             |
| Hooks Git                                  | Husky + lint-staged (Prettier sur les fichiers indexés)                                                                                                                        |
| CI/CD                                      | `.github/workflows/ci-cd.yml` : lint, types, tests, build ; images et déploiement si `DEPLOY_ENABLED=true`                                                                     |
| Déploiement                                | `apps/*/Dockerfile`, `infrastructure/k8s/*`, `DEPLOYMENT.md`                                                                                                                   |

## Choix notables

- **Santé** : `/api/v1/health/live` (vivant, sans dépendance) et `/api/v1/health` (base + Redis, 503 si l'un est en panne). Kubernetes utilise le premier pour redémarrer un conteneur bloqué et le second pour couper le trafic sans redémarrer.
- **Démarrage tolérant** : l'API démarre même si la base ou Redis sont injoignables ; `/health` le signale. En revanche, une **variable d'environnement manquante arrête le démarrage**, avec la liste des problèmes.
- **Erreurs** : les messages techniques de NestJS ne sont jamais renvoyés. Chaque erreur suit le format `{ error: { code, message, details } }`, en français. Une erreur inattendue renvoie 500 `INTERNAL_ERROR` sans détail interne (la trace complète va dans les journaux).
- **Même domaine** pour le site et l'API : l'Ingress envoie `/api` à l'API ; en développement, Next redirige `/api` vers `localhost:4000`. Aucun CORS, cookie de session de premier niveau (module 01).
- **Packages internes compilés en CommonJS** (`dist/`), consommés par l'API (Nest/tsc) et le site.
- **Docker** : `pnpm fetch` + installation hors ligne filtrée, puis `pnpm deploy --prod` pour une image d'API sans dépendances de développement ; le client Prisma est généré dans l'image finale (moteur adapté à Debian).
- **pnpm 10.34.9** (version installée sur le poste ; le kit indiquait 9.15).

## Tests

| Fichier                                             | Ce qui est vérifié                                                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/src/money.test.ts`                 | Montants FCFA entiers, refus des décimales, format `500 000 FCFA` (scénario 3)                                                      |
| `packages/validation/src/pagination.test.ts`        | Paramètres de liste par défaut, conversion, refus des valeurs dangereuses                                                           |
| `packages/permissions/src/catalog.test.ts`          | Format `<module>.<ressource>.<action>`, 8 rôles par défaut, rôles sensibles                                                         |
| `apps/api/src/core/config/env.test.ts`              | Configuration : valeurs par défaut, conversions, message lisible si incomplète                                                      |
| `apps/api/src/core/health/__tests__/health.spec.ts` | `/health` 200 et 503 (base ou Redis en panne), 404 au format standard, erreur métier, 500 sans fuite, 400 Zod, en-têtes de sécurité |
| `tests/e2e/specs/plateforme.spec.ts`                | Bout en bout : `/api/v1/health` et page d'accueil sur l'environnement lancé                                                         |

## Ce qui n'est pas dans ce module

- Pas de test d'isolation multi-tenant ni de permission : il n'y a encore ni table métier ni route protégée (module 01).
- Le worker (`APP_ROLE=worker`), MinIO et Mailpit en Kubernetes arrivent avec les modules qui en ont besoin (02, 06, 08, 16).

# Prompt 00 — Analyse et initialisation du monorepo

Lis `CLAUDE.md` puis `docs/PRD.md` en entier.

## Partie A — Analyse (PRD §16.2, étapes 1 à 3)
Avant d'écrire du code, produis :
1. `docs/architecture/ARCHITECTURE.md` : architecture globale, découpage en modules, contrats entre modules, événements métier, flux d'authentification et de résolution du tenant, stratégie RLS.
2. `docs/architecture/DECISIONS.md` : les décisions de la stack (reprendre CLAUDE.md §3) avec leur justification.
3. `docs/database/DATABASE.md` : liste des entités du PRD §7, regroupées par module, avec leurs relations principales et un diagramme Mermaid du socle.
4. `PERMISSIONS.md` : catalogue des permissions `<module>.<ressource>.<action>` et matrice des rôles par défaut (PRD §3).
5. `ROADMAP.md` : les modules 00 à 23 de `PROJECT_STATUS.md` avec leurs dépendances.
6. Une liste des **risques techniques** et des **questions ouvertes**, à ajouter dans `PROJECT_STATUS.md` > Décisions en attente.

Arrête-toi et montre-moi un résumé. Attends ma validation avant la partie B.

## Partie B — Initialisation
1. Monorepo pnpm + Turborepo selon l'arborescence de CLAUDE.md §4. Les fichiers `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `docker-compose.yml` et `.env.example` existent déjà à la racine : complète-les, ne les écrase pas sans raison.
2. `apps/web` : Next.js (App Router, TypeScript strict, Tailwind, ESLint), shadcn/ui initialisé, police Inter, palette de CLAUDE.md §8 dans la configuration Tailwind.
3. `apps/api` : NestJS, préfixe `/api/v1`, configuration validée par Zod au démarrage, filtre d'erreurs global au format standard, logger structuré (pino), endpoint `GET /api/v1/health` qui vérifie la base et Redis.
4. `packages/database` : Prisma configuré, schéma vide prêt, scripts `db:migrate`, `db:seed`, `db:studio`.
5. `packages/validation`, `packages/shared`, `packages/permissions` et `packages/ui` : squelettes avec export, tsconfig partagé.
6. Outils : ESLint + Prettier partagés, Vitest configuré dans api et packages, Playwright dans `tests/e2e`, Husky + lint-staged, scripts racine `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`.
7. CI GitHub Actions : install, lint, typecheck, test, avec un service PostgreSQL.
8. Fichiers de doc vides mais structurés : `README.md`, `API.md`, `MODULES.md`, `DEPLOYMENT.md`, `CHANGELOG.md`.

## Vérification
- `docker compose up -d`, `pnpm install`, `pnpm dev` : le web répond sur :3000, `/api/v1/health` renvoie OK sur :4000.
- `pnpm lint`, `pnpm typecheck` et `pnpm test` passent.
- Mets à jour `PROJECT_STATUS.md` (module 00 ✅) et fais un commit.

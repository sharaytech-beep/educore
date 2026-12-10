# Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

### Ajouté

- Kit de démarrage : CLAUDE.md, PRD, prompts par module, commandes Claude Code, docker-compose.
- Module 00, partie A (analyse) : `docs/architecture/ARCHITECTURE.md`, `docs/architecture/DECISIONS.md`, `docs/database/DATABASE.md`, `PERMISSIONS.md`, `ROADMAP.md` ; risques techniques et questions ouvertes dans `PROJECT_STATUS.md`.
- Module 00, partie B : monorepo pnpm 10 + Turborepo ; packages `tsconfig`, `eslint-config`, `shared` (montants FCFA entiers, dates), `validation` (pagination, format d'erreur), `permissions` (catalogue, 8 rôles par défaut), `ui`, `database` (Prisma) ; API NestJS (`/api/v1/health/live`, `/api/v1/health` avec contrôle base + Redis, configuration validée par Zod, erreurs `{ error: { code, message, details } }` en français, journaux pino avec identifiant de requête) ; web Next.js (Tailwind 4, palette, Inter, page d'état de la plateforme) ; Vitest, Playwright, ESLint, Prettier, Husky ; Dockerfiles API et web ; CI GitHub Actions ; manifestes Kubernetes et scripts de création de la base et des secrets ; `DEPLOYMENT.md`, `API.md`, `MODULES.md`, `docs/modules/00-initialisation.md`.

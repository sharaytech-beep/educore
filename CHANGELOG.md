# Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

### Ajouté

- Kit de démarrage : CLAUDE.md, PRD, prompts par module, commandes Claude Code, docker-compose.
- Module 00, partie A (analyse) : `docs/architecture/ARCHITECTURE.md`, `docs/architecture/DECISIONS.md`, `docs/database/DATABASE.md`, `PERMISSIONS.md`, `ROADMAP.md` ; risques techniques et questions ouvertes dans `PROJECT_STATUS.md`.
- Module 00, partie B : monorepo pnpm 10 + Turborepo ; packages `tsconfig`, `eslint-config`, `shared` (montants FCFA entiers, dates), `validation` (pagination, format d'erreur), `permissions` (catalogue, 8 rôles par défaut), `ui`, `database` (Prisma) ; API NestJS (`/api/v1/health/live`, `/api/v1/health` avec contrôle base + Redis, configuration validée par Zod, erreurs `{ error: { code, message, details } }` en français, journaux pino avec identifiant de requête) ; web Next.js (Tailwind 4, palette, Inter, page d'état de la plateforme) ; Vitest, Playwright, ESLint, Prettier, Husky ; Dockerfiles API et web ; CI GitHub Actions ; manifestes Kubernetes et scripts de création de la base et des secrets ; `DEPLOYMENT.md`, `API.md`, `MODULES.md`, `docs/modules/00-initialisation.md`.
- Module 01, socle : schéma (16 tables) et migration avec RLS PostgreSQL, deux comptes PostgreSQL (propriétaire / application), extension Prisma d'isolation par établissement ; catalogue de 131 permissions transcrit de `PERMISSIONS.md` (test de concordance) ; sessions en base, MFA TOTP avec codes de secours, verrouillage progressif, mot de passe oublié / changement / initial, vérification d'e-mail, invitations, accès exceptionnel du Super Admin en lecture seule, journal d'audit en ajout seul ; guard central fermé par défaut et contrôle d'origine ; écrans de connexion, MFA, mots de passe, choix d'établissement, invitation, accueil et journal d'audit ; `useCan()` ; seed de développement et commande `create-super-admin` ; 78 nouveaux tests dont l'isolation A/B sur PostgreSQL.

### Modifié

- Directeur des études : rôle sensible (MFA obligatoire). Le Directeur général peut attribuer tous les rôles de son établissement (exception à la règle d'escalade, `PERMISSIONS.md` §1).
- `docker-compose.yml` : une instance PostgreSQL avec les bases `educore` et `educore_test` et les deux comptes ; CI alignée.
- `SESSION_SECRET` retiré (jetons de session aléatoires, seule leur empreinte est stockée).

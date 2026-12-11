# Changelog

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

### Ajouté

- Kit de démarrage : CLAUDE.md, PRD, prompts par module, commandes Claude Code, docker-compose.
- Module 00, partie A (analyse) : `docs/architecture/ARCHITECTURE.md`, `docs/architecture/DECISIONS.md`, `docs/database/DATABASE.md`, `PERMISSIONS.md`, `ROADMAP.md` ; risques techniques et questions ouvertes dans `PROJECT_STATUS.md`.
- Module 00, partie B : monorepo pnpm 10 + Turborepo ; packages `tsconfig`, `eslint-config`, `shared` (montants FCFA entiers, dates), `validation` (pagination, format d'erreur), `permissions` (catalogue, 8 rôles par défaut), `ui`, `database` (Prisma) ; API NestJS (`/api/v1/health/live`, `/api/v1/health` avec contrôle base + Redis, configuration validée par Zod, erreurs `{ error: { code, message, details } }` en français, journaux pino avec identifiant de requête) ; web Next.js (Tailwind 4, palette, Inter, page d'état de la plateforme) ; Vitest, Playwright, ESLint, Prettier, Husky ; Dockerfiles API et web ; CI GitHub Actions ; manifestes Kubernetes et scripts de création de la base et des secrets ; `DEPLOYMENT.md`, `API.md`, `MODULES.md`, `docs/modules/00-initialisation.md`.
- Module 01, socle : schéma (16 tables) et migration avec RLS PostgreSQL, deux comptes PostgreSQL (propriétaire / application), extension Prisma d'isolation par établissement ; catalogue de 131 permissions transcrit de `PERMISSIONS.md` (test de concordance) ; sessions en base, MFA TOTP avec codes de secours, verrouillage progressif, mot de passe oublié / changement / initial, vérification d'e-mail, invitations, accès exceptionnel du Super Admin en lecture seule, journal d'audit en ajout seul ; guard central fermé par défaut et contrôle d'origine ; écrans de connexion, MFA, mots de passe, choix d'établissement, invitation, accueil et journal d'audit ; `useCan()` ; seed de développement et commande `create-super-admin` ; 78 nouveaux tests dont l'isolation A/B sur PostgreSQL.
- Module 02, établissement : paramètres en étapes (identité, coordonnées, informations légales, préférences, logo) ; signataires avec signature et cachet chiffrés ; campus, départements et salles avec archivage ; années académiques (préparation → ouverte → clôturée en lecture seule, année courante unique, périodes) avec contraintes PostgreSQL contre les chevauchements ; numérotation paramétrable sans doublon (100 appels parallèles testés) ; sélecteur d'année dans le header, mémorisé dans la session ; service de stockage des fichiers commun ; seed de démonstration ; 42 nouveaux tests.
- Interface dans le design final (avancé du module 05) : sidebar repliable selon les permissions, header (établissement, année académique, profil), notifications, tableau de bord avec indicateurs réels et calendrier de l'année, page « Mon compte », pages de connexion redessinées, composants `PageHeader`, `KpiCard`, `Table`, `Menu`, `Toast`.

### Modifié

- Module 05 : registre des 21 modules (activation par établissement, dépendances, `403 MODULE_DISABLED`, onglet « Modules »), recherche globale Ctrl+K, cloche de notifications branchée, `DataTable` (tri, filtres, sélection, export Excel), `FormStepper`, `StatusBadge`, `MoneyDisplay`, `DateDisplay`, tableau de bord sur `GET /dashboard/summary` alimenté par les modules, dernières opérations du journal en français ; 13 nouveaux tests et un test e2e connexion → tableau de bord.
- Emblème de l'établissement (version carrée du logo, `POST/GET/DELETE /institution/emblem`) affiché en haut de la barre latérale à la place de l'icône EDUCORE ; emblème IUP-Santé découpé du logo pour l'Institut A de démonstration.
- Couleurs propres à chaque établissement (D-18) : couleur principale et d'accent réglables à l'étape « Charte graphique » des paramètres, appliquées à toute l'interface après connexion ; Institut A de démonstration réglé aux couleurs du logo IUP-Santé (violet `#670CD7`, vert `#0ABA00`).
- Police de l'interface : Calibri, charte d'IUP-Santé (Carlito en repli quand Calibri n'est pas installée, D-17). Logo de l'établissement actif affiché en haut de la sidebar (`logoUrl` ajouté aux établissements de `/auth/me`).
- Stockage des fichiers sur disque comme Transit (D-10 modifiée) : MinIO retiré de `docker-compose.yml` ; volume `educore-storage-pvc` et clé `FILES_ENCRYPTION_KEY` ajoutés au déploiement.
- Directeur des études : rôle sensible (MFA obligatoire). Le Directeur général peut attribuer tous les rôles de son établissement (exception à la règle d'escalade, `PERMISSIONS.md` §1).
- `docker-compose.yml` : une instance PostgreSQL avec les bases `educore` et `educore_test` et les deux comptes ; CI alignée.
- `SESSION_SECRET` retiré (jetons de session aléatoires, seule leur empreinte est stockée).

# CLAUDE.md — EDUCORE

Ce fichier est lu automatiquement par Claude Code à chaque session. Il fait foi pour toutes les décisions techniques du projet.

## 1. Le projet

EDUCORE est un ERP éducatif SaaS, utilisable par plusieurs établissements (multi-tenant), pour les universités, instituts et écoles professionnelles du Sénégal et d'Afrique francophone.
Le cahier des charges complet se trouve dans `docs/PRD.md`. **Relis la section du PRD concernée avant de travailler sur un module.**

- Langue de l'interface : français. Le code (variables, tables, fonctions) est en anglais.
- Devise par défaut : FCFA (XOF), **sans décimales**.
- Fuseau horaire par défaut : `Africa/Dakar`.

## 2. Reprendre le travail

Au début de chaque session :
1. Lis `PROJECT_STATUS.md` pour savoir où en est le projet.
2. Lis le prompt du module en cours dans `docs/prompts/`.
3. À la fin de chaque étape importante, mets à jour `PROJECT_STATUS.md` et `CHANGELOG.md`.

## 3. Stack technique (décisions arrêtées)

| Couche | Choix |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| Frontend | Next.js (App Router) + React + TypeScript strict + Tailwind CSS + shadcn/ui (Radix) + Recharts + TanStack Table |
| Backend | NestJS (TypeScript) dans `apps/api`, API REST préfixée `/api/v1` |
| Validation | Zod, schémas partagés dans `packages/validation` (front et back) |
| Base de données | PostgreSQL 16 + Prisma, migrations versionnées |
| Isolation des tenants | `institutionId` sur toutes les tables métier + extension Prisma qui filtre automatiquement + Row Level Security PostgreSQL |
| Authentification | Sessions en base (`user_sessions`), cookie httpOnly/secure/SameSite, mots de passe hachés en argon2id, MFA TOTP pour les profils sensibles, limitation des tentatives |
| Files d'attente | BullMQ + Redis (notifications, génération de PDF lourds, relances) |
| Stockage | Disque (volume Kubernetes en ligne, dossier local en développement), derrière un service unique ; fichiers servis par l'API après contrôle des permissions (D-10 modifiée le 10/12/2026) |
| Documents | PDF : HTML vers PDF via Playwright/Chromium côté serveur ; Excel : exceljs |
| E-mails en dev | Mailpit |
| Tests | Vitest (unitaires), Vitest + Supertest + base de test (intégration), Playwright (e2e) |
| Déploiement | Docker, environnements dev / test / prod, aucune dépendance à un hébergeur précis |

Ne change aucun de ces choix sans le signaler explicitement et l'inscrire dans `docs/architecture/DECISIONS.md`.

## 4. Organisation du code

```
educore/
├── apps/
│   ├── web/                 # Next.js : back-office, portails étudiant / enseignant / parent, pages publiques
│   └── api/                 # NestJS
│       └── src/
│           ├── core/        # auth, tenant context, permissions guard, audit, erreurs, config
│           └── modules/     # un dossier par module métier
│               └── <module>/
│                   ├── <module>.module.ts
│                   ├── <module>.controller.ts
│                   ├── <module>.service.ts      # règles métier
│                   ├── <module>.repository.ts   # accès Prisma uniquement ici
│                   ├── <module>.events.ts       # événements métier émis
│                   ├── <module>.permissions.ts  # permissions déclarées par le module
│                   └── __tests__/
├── packages/
│   ├── database/            # schema.prisma, migrations, client Prisma avec extension tenant, seed
│   ├── validation/          # schémas Zod partagés
│   ├── permissions/         # catalogue des permissions, rôles par défaut, helpers can()
│   ├── shared/              # types, constantes, utilitaires (money, dates, numérotation)
│   └── ui/                  # composants React réutilisables (DataTable, KpiCard, FormStepper…)
├── infrastructure/          # docker, scripts de sauvegarde/restauration
├── tests/e2e/               # Playwright
└── docs/
```

### Règles de dépendance
- Un module n'importe **jamais** le repository d'un autre module. Il passe par le service public de l'autre module (contrat explicite) ou réagit à un événement métier.
- Pas de dépendances circulaires entre modules.
- Le frontend ne contient aucune règle métier : il appelle l'API. Les calculs (moyennes, soldes, conflits d'emploi du temps) sont faits côté serveur.

## 5. Règles non négociables (PRD §8, §16.1, §16.6)

1. **Multi-tenant** : toute table métier a `institution_id` (non nul, indexé). Toute requête est filtrée par le tenant courant. Un test d'isolation existe pour chaque module : un utilisateur de l'établissement A n'accède jamais aux données de l'établissement B (on renvoie 404, pas 403).
2. **Permissions vérifiées côté serveur**, sur chaque route, avec le guard central. Jamais contournées « pour le développement ».
3. **Aucune fonctionnalité factice** : chaque bouton fait une vraie action, chaque tableau de bord lit la base, aucune donnée codée en dur dans l'UI. Les données fictives ne servent qu'au seed de développement (`pnpm db:seed`), jamais en production.
4. **Argent** : montants en entiers FCFA (`Int`/`BigInt`), jamais en `Float`. Toute opération financière se fait dans une transaction. On ne supprime jamais un paiement : on l'annule avec un motif. Chaque transaction a une référence unique. Le total des paiements affectés ne dépasse jamais le reste dû.
5. **Notes** : stockées en `Decimal`. Les règles de calcul (coefficients, barèmes, compensation, crédits) sont **paramétrées en base**, jamais codées en dur. Une note validée est verrouillée. Toute correction est tracée (ancienne valeur, nouvelle valeur, auteur, motif).
6. **Historique** : pas de suppression en cascade des données financières ni académiques officielles. On utilise le soft delete (`deletedAt`) et des tables d'historique.
7. **Audit** : toute opération sensible écrit dans `audit_logs` (qui, quoi, quand, tenant, avant/après).
8. **Secrets** : jamais côté client, jamais commités. Tout passe par `.env` (voir `.env.example`).
9. **Désactiver un module** ne supprime jamais ses données.
10. **IA et décisions** : les décisions de notation, d'admission et de sanction restent sous contrôle humain.

## 6. Conventions

- Tables en `snake_case` au pluriel (`student_enrollments`), modèles Prisma en `PascalCase` avec `@@map`.
- Chaque table métier a les champs `id` (uuid), `institutionId`, `createdAt`, `updatedAt`, `createdById` et `updatedById` si pertinent, et `deletedAt` si soft delete.
- Permissions nommées `<module>.<ressource>.<action>`, par exemple `finance.invoice.create` ou `grades.grade.validate`.
- Erreurs API au format `{ error: { code, message, details } }`, avec un message compréhensible en français.
- Pagination, tri et filtres côté serveur pour toutes les listes : `?page=&pageSize=&sort=&q=`.
- Numérotation configurable par établissement : matricules, factures, reçus, documents.
- Un commit par étape cohérente, en Conventional Commits (`feat(finance): …`).

## 7. Définition de « terminé » pour un module

Un module n'est terminé que si :
- [ ] le schéma Prisma et la migration sont faits, avec index et contraintes ;
- [ ] le service, le controller et les validations Zod sont faits, et les permissions sont déclarées et appliquées ;
- [ ] les écrans sont branchés sur la vraie API, avec chargement, état vide, erreurs et confirmations ;
- [ ] il y a des tests unitaires sur les règles métier, des tests d'intégration sur l'API et un **test d'isolation multi-tenant** ;
- [ ] les tests de permissions passent (un rôle non autorisé reçoit un refus) ;
- [ ] `pnpm lint`, `pnpm typecheck` et `pnpm test` passent ;
- [ ] `docs/modules/<module>.md`, `PERMISSIONS.md`, `PROJECT_STATUS.md` et `CHANGELOG.md` sont à jour.

## 8. Design UI

Palette (D-83) : violet nuit `#1E0B3D`, violet principal `#670CD7`, violet clair `#F4EEFD`, gris clair `#F3F5F9`, gris texte `#64748B`, vert `#16A34A`, orange `#F59E0B`, rouge `#DC2626`. Police Calibri (Carlito, son équivalent libre, quand Calibri n'est pas installée ; D-17).
Sidebar à gauche générée selon les modules activés et les permissions. Header avec sélecteur d'établissement/campus, sélecteur d'année académique, recherche, notifications et profil. Les formulaires longs sont découpés en étapes. Les tableaux ont pagination, filtres et export Excel/PDF.

## 9. Commandes utiles

```bash
pnpm install
docker compose up -d          # postgres, redis, minio, mailpit
pnpm db:migrate               # prisma migrate dev
pnpm db:seed                  # données de développement uniquement
pnpm dev                      # web + api
pnpm test | pnpm test:e2e | pnpm lint | pnpm typecheck
```

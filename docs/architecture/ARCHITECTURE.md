# Architecture d'EDUCORE

> Version 0.1 — 10 décembre 2026 — module 00, partie A (analyse).
> Références : PRD §2, §6, §8, §10, §13, §16 ; `CLAUDE.md` ; `docs/architecture/DECISIONS.md`.

## 1. Vue d'ensemble

EDUCORE est un **monolithe modulaire** (PRD §6.2) : une seule API, un seul site web et une seule base de données, mais un code découpé en modules métier aux frontières strictes. Les microservices sont explicitement écartés pour la première version.

```mermaid
flowchart LR
  subgraph Clients
    B[Navigateur<br/>back-office, portails]
    P[Pages publiques<br/>candidature, vérification QR]
  end
  subgraph Plateforme
    W[apps/web<br/>Next.js App Router]
    A[apps/api<br/>NestJS /api/v1]
    K[worker<br/>même code NestJS, rôle « worker »]
  end
  subgraph Données
    PG[(PostgreSQL 16<br/>RLS)]
    R[(Redis<br/>BullMQ)]
    S3[(Stockage S3<br/>MinIO)]
  end
  subgraph Externes
    M[SMTP]
    SMS[SMS / WhatsApp]
    PAY[Wave / Orange Money]
  end
  B --> W
  P --> W
  W -->|HTTP, cookie de session| A
  A --> PG
  A --> R
  A -->|URLs signées| S3
  R --> K
  K --> PG
  K --> S3
  K --> M
  K --> SMS
  PAY -->|webhooks signés| A
```

| Composant  | Rôle                                                              | Ne fait jamais                                                     |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------------------ |
| `apps/web` | Affichage, formulaires, navigation, appels à l'API                | Calcul métier (moyennes, soldes, conflits), accès direct à la base |
| `apps/api` | Règles métier, permissions, isolation des tenants, audit          | Rendu d'interface                                                  |
| worker     | Tâches longues : PDF, notifications, relances, imports volumineux | Recevoir du trafic HTTP public                                     |
| PostgreSQL | Source de vérité, RLS par établissement                           | —                                                                  |
| Redis      | Files BullMQ, limitation de débit                                 | Stocker une donnée métier durable                                  |
| S3 / MinIO | Fichiers : photos, pièces, PDF générés, supports de cours         | Être exposé publiquement : accès par URLs signées temporaires      |

Le worker est **la même image** que l'API, lancée avec `APP_ROLE=worker`. Il porte Chromium pour les PDF, ce qui garde l'API légère (voir DECISIONS D-11).

## 2. Organisation du code

```
educore/
├── apps/
│   ├── web/                      # Next.js : back-office, portails, pages publiques
│   │   └── src/app/
│   │       ├── (auth)/           # connexion, MFA, mot de passe oublié
│   │       ├── (backoffice)/     # layout sidebar + header, une route par module
│   │       ├── etudiant/  enseignant/  parent/   # portails
│   │       ├── candidater/[slug]/                # candidature publique
│   │       └── verifier/[code]/                  # vérification publique des documents
│   └── api/
│       └── src/
│           ├── main.ts           # APP_ROLE=api | worker
│           ├── core/             # transverse, sans logique métier
│           │   ├── config/       # variables d'environnement validées par Zod
│           │   ├── auth/         # sessions, MFA, guard d'authentification
│           │   ├── tenant/       # TenantContext (AsyncLocalStorage), résolution
│           │   ├── permissions/  # @RequirePermission, PermissionsGuard, policies
│           │   ├── modules-registry/  # module activé ? sinon 403 MODULE_DISABLED
│           │   ├── audit/        # AuditService
│           │   ├── events/       # outbox + dispatcher
│           │   ├── storage/      # service S3 (URLs signées, contrôle type/taille)
│           │   ├── queue/        # BullMQ
│           │   ├── errors/       # filtre global { error: { code, message, details } }
│           │   └── health/       # /health/live (vivant) et /health (base + Redis)
│           └── modules/          # un dossier par module métier (structure CLAUDE.md §4)
├── packages/
│   ├── database/     # schema.prisma, migrations (dont SQL RLS), client + extension tenant, seed
│   ├── validation/   # schémas Zod partagés web/api
│   ├── permissions/  # catalogue typé, rôles par défaut, can()
│   ├── shared/       # money (FCFA entiers), dates (Africa/Dakar), numérotation, grading (moteur pur)
│   └── ui/           # DataTable, KpiCard, FormStepper, MoneyDisplay…
├── infrastructure/   # docker, k8s, scripts de sauvegarde / restauration
├── tests/e2e/        # Playwright
└── docs/
```

La structure indicative du PRD §16.3 place `modules/` à la racine. On garde celle de `CLAUDE.md` (modules dans `apps/api/src/modules`) : avec NestJS, un module métier est un module Nest, et le séparer de l'API n'apporte rien (DECISIONS D-02).

### Anatomie d'un module

```
modules/finance/
├── finance.module.ts        # déclare controllers, services, policies, abonnements aux événements
├── finance.controller.ts    # HTTP uniquement : validation Zod, @RequirePermission, appel du service
├── finance.service.ts       # règles métier, transactions, audit, émission d'événements
├── finance.repository.ts    # SEUL endroit qui touche Prisma pour ce module
├── finance.events.ts        # types des événements émis
├── finance.permissions.ts   # permissions déclarées (reprises du catalogue packages/permissions)
├── finance.policies.ts      # contrôles de portée (ex. étudiant → ses factures)
└── __tests__/
```

### Règles de dépendance

1. Un module n'importe **jamais** le repository d'un autre module.
2. Pour **lire** chez un autre module, il appelle son **service public**, c'est-à-dire les méthodes exportées par son `*.module.ts` (contrat explicite, typé).
3. Pour **réagir** à ce qui se passe ailleurs, il s'abonne à un **événement métier**.
4. Pas de dépendance circulaire. Le sens autorisé suit le graphe de `ROADMAP.md`, et un test d'architecture (dependency-cruiser) le vérifie en CI.
5. `core/` ne dépend d'aucun module métier.

## 3. Requête type : authentification et résolution du tenant

```mermaid
sequenceDiagram
  participant N as Navigateur
  participant W as Next.js
  participant A as API (guards)
  participant DB as PostgreSQL
  N->>W: GET /etudiants (cookie educore_sid)
  W->>A: GET /api/v1/students?page=1 (cookie transmis)
  A->>A: AuthGuard : hash(cookie) → user_sessions (non expirée, non révoquée)
  A->>A: TenantGuard : active_institution_id de la session<br/>+ appartenance vérifiée (user_institutions)
  A->>A: ModuleGuard : module « students » activé pour l'établissement ?
  A->>A: PermissionsGuard : students.student.read dans une portée valide ?
  A->>DB: BEGIN; SET LOCAL app.current_institution_id = '…'; SELECT … ; COMMIT
  DB-->>A: lignes filtrées par la RLS ET par l'extension Prisma
  A-->>W: 200 { data, meta: { page, pageSize, total } }
  W-->>N: page rendue
```

- **Session** : jeton aléatoire de 256 bits dans un cookie `httpOnly`, `Secure`, `SameSite=Lax`. Seul le hash SHA-256 est stocké dans `user_sessions`. Expiration glissante et absolue, rotation à la connexion et au changement de privilèges, révocation immédiate.
- **Établissement actif** : stocké dans la session. Le changer passe par `POST /api/v1/auth/active-institution`, qui vérifie l'appartenance et écrit dans l'audit. Il n'est **jamais** lu depuis un paramètre libre de la requête.
- **Année académique active** : en-tête `X-Academic-Year-Id`, validé (l'année doit appartenir au tenant). À défaut, on prend l'année courante de l'établissement.
- **Même domaine** pour le site et l'API (`/` et `/api` derrière le même Ingress) : pas de CORS, cookie de premier niveau. Protection CSRF : `SameSite=Lax`, plus un contrôle de l'en-tête `Origin` sur toutes les requêtes qui modifient des données.
- **Ressource d'un autre établissement** : on renvoie **404**, jamais 403, pour ne pas révéler son existence.

## 4. Isolation multi-tenant : trois verrous

| Verrou              | Mécanisme                                                                                                                                                                           | Ce qu'il arrête                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 1. Contexte         | `TenantContext` (AsyncLocalStorage) posé par le `TenantGuard`. Absent → erreur 500 `TENANT_CONTEXT_MISSING`, jamais une requête sans filtre.                                        | Un oubli dans un job ou un service           |
| 2. Extension Prisma | Sur chaque modèle marqué tenant : `where.institutionId` ajouté en lecture, `data.institutionId` imposé en écriture. Une valeur contradictoire est rejetée.                          | Une requête Prisma mal écrite                |
| 3. RLS PostgreSQL   | `ENABLE` + `FORCE ROW LEVEL SECURITY` sur chaque table tenant. Policy : `institution_id = current_setting('app.current_institution_id', true)::uuid` en `USING` et en `WITH CHECK`. | Une requête SQL brute, un bug de l'extension |

**Comptes PostgreSQL** (DECISIONS D-06) :

- `educore_owner` : propriétaire du schéma, utilisé **seulement** par `prisma migrate deploy` (conteneur d'initialisation).
- `educore_app` : utilisé par l'API et le worker, sans `BYPASSRLS` et sans être propriétaire des tables. La RLS s'applique donc toujours.

**Mise en œuvre** : l'extension Prisma exécute chaque opération tenant dans une transaction qui commence par `SELECT set_config('app.current_institution_id', $1, true)`. Le `true` rend le réglage local à la transaction, ce qui reste compatible avec un pool de connexions. Les transactions métier explicites (paiements, notes) posent le réglage une seule fois au début.

**Tables globales** (sans `institution_id` ni RLS) : `users`, `modules`, `module_dependencies`, `subscription_plans`, `permissions` (le catalogue). Elles sont lues par le code de plateforme ou à travers des tables de liaison, elles-mêmes tenant : `user_institutions`, `institution_modules`, `subscriptions`.

**Super Admin** (PRD §3.1) : il agit sur la plateforme sans contexte tenant. L'accès aux données d'un établissement passe par un **accès exceptionnel** (`exceptional_access_grants` : motif, durée, journal visible par le directeur), jamais par un contournement de la RLS.

## 5. Permissions

- Le catalogue typé est dans `packages/permissions` (voir `PERMISSIONS.md`), avec un nom `<module>.<ressource>.<action>`.
- Un utilisateur a des rôles **avec une portée** (`user_roles.scope_type` : établissement, campus, département, classe ; `scope_id`).
- Côté API, `@RequirePermission('finance.invoice.create')` déclenche le guard central, qui vérifie la permission **dans la portée de la ressource**. Les contrôles fins (« l'enseignant affecté à cette classe », « le parent autorisé pour cet enfant ») sont des **policies** déclarées par le module concerné.
- Côté web, `useCan()` masque les boutons. Ce n'est **jamais** la seule protection.
- Un module désactivé pour l'établissement renvoie `403 MODULE_DISABLED` sur toutes ses routes. Ses données restent intactes (PRD §6.4).

## 6. Événements métier et communication asynchrone

Les modules se parlent par **événements** pour éviter le couplage (PRD §6.2).

**Fiabilité : outbox transactionnelle** (DECISIONS D-09). Le service écrit l'événement dans la table `domain_events`, dans la **même transaction** que le changement métier. Un dispatcher le publie ensuite dans BullMQ, puis les abonnés le consomment avec reprises. On ne perd donc jamais un événement quand la transaction est validée, et on n'en émet jamais un quand elle est annulée. Chaque consommateur est **idempotent** : il garde une trace des identifiants d'événements déjà traités.

| Événement                      | Émis par                    | Consommé par                                       |
| ------------------------------ | --------------------------- | -------------------------------------------------- |
| `application.submitted`        | 06 Admissions               | 16 Notifications                                   |
| `admission.accepted`           | 06 Admissions               | 07 Étudiants (création du dossier + matricule), 16 |
| `enrollment.created`           | 07 Étudiants                | 14 Facturation (facture selon la grille), 16       |
| `enrollment.validated`         | 07 Étudiants                | 16                                                 |
| `student.status_changed`       | 07 Étudiants                | 16, 23 Alumni (passage à « diplômé »)              |
| `document.ready`               | 08 Documents                | 16                                                 |
| `schedule.changed`             | 10 Emplois du temps         | 16                                                 |
| `schedule.session_completed`   | 10 Emplois du temps         | 09 Enseignants (heures réalisées)                  |
| `attendance.recorded`          | 11 Présences                | 16                                                 |
| `attendance.threshold_reached` | 11 Présences                | 16                                                 |
| `grade.published`              | 12 Notes                    | 16                                                 |
| `results.published`            | 13 Délibérations            | 16, 17 Portails, 07 (réinscription proposée)       |
| `invoice.issued`               | 14 Facturation              | 16                                                 |
| `payment.received`             | 15 Paiements                | 14 (statut de la facture), 08 (reçu), 16           |
| `payment.overdue`              | 15 Paiements (job planifié) | 16                                                 |
| `teacher.hours_validated`      | 09 Enseignants              | 14/15 (vacations, plus tard)                       |

**Files BullMQ** : `events`, `pdf` (génération HTML → PDF), `notifications` (e-mail, SMS, WhatsApp), `imports` (Excel/CSV volumineux), `scheduled` (relances d'impayés, alertes de fin de stage, purges).

## 7. Données sensibles et règles transverses

| Règle (CLAUDE.md §5)   | Mise en œuvre                                                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Argent en entiers FCFA | `BigInt` en base, helpers `packages/shared/money`, aucun `Float`, sérialisé en chaîne dans le JSON                                                                                |
| Opérations financières | Transaction + `SELECT … FOR UPDATE` sur la facture ; le total affecté est recalculé en base, jamais côté client                                                                   |
| Notes                  | `Decimal(7,3)` ; moteur de calcul pur dans `packages/shared/grading`, règles en base (`grading_rules`, JSON versionné et validé par Zod)                                          |
| Pas de suppression     | `deletedAt` sur les entités archivables ; annulation motivée pour les finances ; `ON DELETE RESTRICT` sur toutes les clés vers les données financières et académiques officielles |
| Audit                  | `AuditService.log({ action, entity, entityId, before, after })` dans la transaction de l'opération                                                                                |
| Numérotation           | Table `numbering_sequences` + `UPDATE … RETURNING` dans la transaction : pas de doublon ni de trou en accès concurrent                                                            |
| Dates                  | `timestamptz` en UTC en base, affichage en `Africa/Dakar` (ou fuseau de l'établissement) ; dates civiles (naissance, échéances) en `date`                                         |
| Fichiers               | Clés S3 préfixées par `institutionId/` ; téléchargement via URL signée de 5 min, après contrôle de permission                                                                     |
| Erreurs                | `{ error: { code, message, details } }`, message en français ; aucune trace interne envoyée au client                                                                             |
| Journaux               | pino en JSON, identifiant de corrélation par requête, aucune donnée personnelle ni aucun secret dans les logs                                                                     |

## 8. Frontend

- Next.js App Router. Les **composants serveur** appellent l'API en transmettant le cookie de session. Les **composants client** utilisent TanStack Query, avec `fetch` et `credentials: 'include'`.
- Le middleware Next.js redirige vers `/connexion` sans session. Ce n'est qu'un confort : l'API reste seule juge.
- La sidebar est générée depuis le registre « module → entrées de menu → permission requise », filtrée par modules activés et permissions (endpoint `/api/v1/me/navigation`).
- Design : palette et police de `CLAUDE.md` §8, shadcn/ui (Radix), Recharts pour les graphiques, TanStack Table pour les tableaux (pagination, tri et filtres côté serveur).
- Portails pensés pour le mobile, en PWA installable (module 17).

## 9. Déploiement

L'architecture reste indépendante de l'hébergeur (PRD §6.1) : des images Docker et des variables d'environnement. La cible de référence reprend le schéma déjà en production pour les autres projets de l'équipe (DECISIONS D-13) :

```
git push main → GitHub Actions (lint, typecheck, tests) → images Docker Hub (api, web) → SSH → kubectl set image

https://<domaine> ── Ingress Traefik + cert-manager (Let's Encrypt)
   ├─ /api → educore-api     (NestJS)  ─┐
   └─ /    → educore-web     (Next.js)  │── PostgreSQL du serveur (base educore, rôles owner + app)
             educore-worker  (BullMQ)  ─┤── Redis (pod du namespace)
                                         └── MinIO (pod + volume local-path en Retain) ou S3 externe
```

- Les migrations sont appliquées par un conteneur d'initialisation `prisma migrate deploy` (compte `educore_owner`), jamais `migrate dev` ni `db push` en production.
- Les sondes : `GET /api/v1/health/live` (vivant), `GET /api/v1/health` (base et Redis, sonde « prêt »).
- Les secrets sont créés sur le serveur par un script, jamais dans le dépôt.
- Les sauvegardes quotidiennes portent sur `pg_dump` + le contenu du bucket. La procédure de restauration est testée (PRD §17, livrable 15).
- Trois environnements : `dev` (docker compose local), `test`/recette (namespace dédié), `prod`.

## 10. Performance (PRD §13)

- Pagination, tri et filtres **côté serveur** partout. Index composites commençant par `institution_id`.
- Recherche : index trigramme `pg_trgm` sur les noms, matricules et e-mails.
- Tâches lourdes (PDF en lot, imports, notifications) dans des files, jamais dans la requête HTTP.
- Indicateurs : agrégats SQL, puis tables de cache rafraîchies par un job pour les gros volumes (module 18).
- Objectif de test : 10 000 étudiants et 100 000 opérations financières, tableau de bord en moins de 2 s.

## 11. Conformité (PRD §10, loi sénégalaise n° 2008-12)

- Minimisation : aucune donnée de patient dans l'extension santé (PRD §12).
- Droits des personnes : export des données d'un étudiant, rectification tracée, suppression seulement quand la loi l'autorise, et anonymisation plutôt que suppression pour les données officielles.
- Politique de conservation paramétrable par établissement.
- Consentement explicite pour les données alumni.
- La déclaration auprès de la CDP et la localisation de l'hébergement relèvent du client : voir les questions ouvertes dans `PROJECT_STATUS.md`.

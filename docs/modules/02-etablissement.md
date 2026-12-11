# Module 02 — Établissement, campus, départements, salles, années académiques, numérotation

> Prompt : `docs/prompts/02-etablissement-annees.md`. PRD module 01. Décisions D-06, D-10 (modifiée le 10/12/2026).
> État : 🟡 développé et testé sur PostgreSQL ; reste l'export Excel/PDF des tableaux (module 05) et les e2e.

## 1. Ce que fait le module

- **Paramètres de l'établissement**, en 5 étapes : identité (nom, nom officiel, sigle, logo, emblème carré affiché comme icône de l'application à la place de celle d'EDUCORE), charte graphique (couleur
  principale et d'accent, appliquées à toute l'interface, D-18), coordonnées, informations légales (statut, NINEA, RCCM,
  autorisation d'ouverture), préférences (devise, fuseau, langue).
- **Signataires** des documents officiels, avec image de signature et cachet (utilisés par le moteur de documents, module 08).
- **Campus**, **départements** (rattachés à un campus) et **salles** (bâtiment, type, capacité).
- **Années académiques** : en préparation → ouverte → clôturée. Une seule année **courante** par établissement.
  La clôture passe l'année en **lecture seule** sans rien supprimer.
- **Périodes** : semestres, trimestres, inscriptions, examens, vacances, comprises dans leur année.
- **Numérotation** paramétrable (matricules, candidatures, factures, reçus, avoirs, documents), sans doublon.
- **Sélecteur d'année** dans le header, mémorisé dans la session et donc transmis à l'API à chaque requête.

## 2. Règles et où elles sont garanties

| Règle                                                | Garantie                                                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Fin d'année après le début                           | Zod + `CHECK academic_years_dates_check`                                                           |
| Pas de chevauchement entre années d'un établissement | Contrainte d'exclusion `academic_years_no_overlap` (btree_gist), hors années supprimées            |
| Une seule année courante                             | Index unique partiel `academic_years_one_current` ; désignation dans une transaction               |
| Année clôturée jamais courante                       | `CHECK academic_years_closed_not_current` + service                                                |
| Périodes incluses dans leur année                    | Service (`PERIOD_OUTSIDE_YEAR`) ; modifier l'année ne peut pas exclure une période                 |
| Pas de chevauchement entre périodes du même type     | Contrainte d'exclusion `academic_periods_no_overlap`                                               |
| Codes uniques (campus, départements), salles uniques | Index uniques partiels insensibles à la casse, hors éléments supprimés                             |
| Un seul campus principal                             | Index unique partiel `campuses_one_main`                                                           |
| Pas de suppression avec données liées : on archive   | Service (`HAS_LINKED_DATA`) ; suppression logique (`deleted_at`) dans tous les cas                 |
| Numéros sans doublon                                 | `INSERT … ON CONFLICT DO UPDATE SET value = value + 1 RETURNING` dans la transaction de l'appelant |

Les modules suivants ajouteront leur contrôle de données liées dans `SitesService.deleteDepartment` / `deleteRoom`
(filières, enseignants, emplois du temps) et dans `AcademicYearsService.remove`.

## 3. Stockage des fichiers (D-10)

`StorageService` (`apps/api/src/core/storage`) est le seul point d'accès aux fichiers, pour tous les modules :

- dossier `FILES_STORAGE_DIR/<institution_id>/<uuid>.bin` ; jamais le nom d'origine, aucun chemin fourni par le client ;
- format réel reconnu par ses premiers octets (PNG, JPEG, WebP), 2 Mo au plus ; SVG refusé ;
- signatures et cachets **chiffrés** (AES-256-GCM, `FILES_ENCRYPTION_KEY`, à sauvegarder à part et à ne jamais changer) ;
- écriture atomique, pas de fichier orphelin si la base refuse la ligne ; retrait = suppression logique ;
- aucune URL publique : l'API sert le fichier après contrôle de l'établissement et de la permission, avec `nosniff`
  et une politique de sécurité qui interdit tout script.

En ligne : volume `educore-storage-pvc` (`local-path`) monté sur `/app/storage`, comme `transit-storage-pvc`.
Une seule instance de l'API tant que ce volume n'est pas partagé.

## 4. Tables

`files`, `institution_signatories`, `campuses`, `departments`, `rooms`, `academic_years`, `academic_periods`,
`numbering_sequences`, `numbering_counters` : toutes avec `institution_id` et RLS (`tenant_isolation`), et déclarées
dans `TENANT_MODELS`. Colonnes ajoutées : `institutions` (identité, coordonnées, légal, `logo_file_id`) et
`user_sessions.active_academic_year_id`. Migration : `20261210125132_etablissement_annees`.

## 5. Contrats pour les autres modules

- `AcademicYearsService.resolveActive(client?)` : année de travail de la requête (choisie dans le header si elle existe
  dans l'établissement, sinon l'année courante).
- `NumberingService.next(type, { client?, academicYearId?, at? })` : prochain numéro. Passer `client` (la transaction de
  l'opération) pour qu'un numéro ne soit consommé que si l'opération réussit.
- `StorageService.saveImage / read / remove`.

## 6. Permissions

Aucune nouvelle permission : celles de `PERMISSIONS.md` (`institution.*`). Deux routes sont ouvertes à **tout membre**
de l'établissement, car le header en a besoin : le logo (`GET /institution/logo`) et le sélecteur d'année
(`GET /academic-years/options`, `POST /academic-years/select`, nom et statut des années seulement).
La clôture d'une année est réservée au DG (`institution.academic_year.close`).

## 7. Écrans

`/etablissement` : onglets Paramètres (étapes + logo), Campus et départements, Salles, Années académiques,
Signataires, Numérotation. Chaque écran gère chargement, état vide, erreurs (messages de l'API sous chaque champ) et
confirmation des actions importantes. Les onglets et boutons suivent les permissions (`useCan`) ; l'API vérifie toujours.

## 8. Tests

- Unitaires : formats de numérotation et année dans le fuseau (`packages/shared`), schémas Zod (`packages/validation`),
  stockage (format réel, chiffrement, orphelins, nom de fichier).
- Intégration (`apps/api/src/modules/institution/__tests__`, 20 tests sur PostgreSQL avec le compte soumis à la RLS) :
  dates, chevauchements, année courante unique, clôture et lecture seule, suppression refusée avec données liées,
  fichiers, sélecteur du header, **100 numéros en parallèle tous différents**, numéro non consommé si la transaction
  est annulée, **isolation A/B (404)**, **permissions (403)**.

## 9. Définition de terminé

- [x] Schéma, migration, index et contraintes
- [x] Services, controllers, validations Zod, permissions appliquées
- [x] Écrans branchés sur l'API, avec chargement, état vide, erreurs et confirmations
- [x] Tests unitaires, d'intégration, d'isolation et de permissions
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`
- [x] Documentation (ce fichier, `API.md`, `PROJECT_STATUS.md`, `CHANGELOG.md`)
- [ ] Export Excel/PDF des tableaux : avec le composant `DataTable` du module 05
- [ ] Tests e2e Playwright (navigateurs non installés sur le poste)

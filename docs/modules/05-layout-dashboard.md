# Module 05 — Layout, navigation dynamique, tableau de bord v1

Référence : PRD §5, §6.4 et §9 ; prompt `docs/prompts/05-layout-dashboard.md`.

## 1. Ce que fait le module

- **Interface** : barre latérale repliable (tiroir sur mobile) générée depuis le registre `apps/web/src/lib/nav.ts`
  (entrée → permission requise → module), header avec établissement, recherche globale, année académique,
  notifications et profil. Couleurs et emblème de l'établissement (D-18).
- **Registre des modules** : 21 modules (20 du PRD + extension santé), activés par défaut, désactivables par le
  directeur général (onglet Établissement → Modules), avec contrôle des dépendances. Un module désactivé disparaît du
  menu et son API répond `403 MODULE_DISABLED` ; ses données sont conservées (D-19).
- **Recherche globale (Ctrl+K)** : écrans accessibles, puis données de l'établissement selon les permissions
  (campus, départements, salles ; chaque module ajoute les siennes).
- **Notifications** : cloche branchée sur la table `notifications` (chacun ne voit que les siennes), rafraîchie chaque
  minute. Les modules métier en produiront avec `NotificationsService.notify()` (envois e-mail/SMS : module 16).
- **Tableau de bord directeur v1** : `GET /dashboard/summary`, uniquement des indicateurs dont les données existent,
  fournis par les modules ; année de travail et son calendrier ; dernières opérations du journal.
- **Composants** : `DataTable` (pagination, tri, recherche et filtres serveur, sélection, export Excel), `KpiCard`,
  `PageHeader`, `EmptyState`, `ConfirmDialog`, `FormStepper`, `StatusBadge`, `MoneyDisplay` (« 500 000 FCFA »),
  `DateDisplay` (fr-SN), `Switch`. Export Excel côté API : `core/export/xlsx.ts` (formules neutralisées).

## 2. Règles et où elles sont garanties

| Règle                                                 | Garantie                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| Module désactivé → 403 `MODULE_DISABLED`, menu masqué | `AuthGuard` + `PermissionService` (permissions du module retirées)    |
| Dépendances entre modules                             | `activationBlockers()` (packages/shared), appelé par `ModulesService` |
| Données conservées                                    | Désactiver n'écrit qu'une ligne `institution_modules.enabled = false` |
| Notifications privées                                 | Filtre `userId` dans chaque requête + RLS par établissement           |
| Lien de notification interne                          | Contrainte `notifications_link_internal` + contrôle dans `notify()`   |
| Recherche limitée aux droits                          | Fournisseurs filtrés par permission, dans l'établissement courant     |
| Export sans injection de formule                      | `buildXlsx()` préfixe les cellules commençant par `= + - @`           |

## 3. Tables

`modules` (plateforme), `institution_modules` et `notifications` (RLS par établissement).

## 4. Tests

- `modules.test.ts` (registre, rattachement des permissions, dépendances), `xlsx.test.ts`.
- `workspace.integration.spec.ts` : désactivation (403 `MODULE_DISABLED`, permissions retirées, autre établissement
  intact, audit), dépendances, maintenance, recherche (isolation, permissions), tableau de bord, notifications.
- e2e : `tests/e2e/specs/tableau-de-bord.spec.ts` (connexion → tableau de bord, menu, Ctrl+K, cloche).

## 5. Reste à faire

- Sélecteur de campus dans le header : il n'aura d'effet qu'avec des données rattachées à un campus (étudiants,
  emplois du temps) ; il arrivera avec le module 07.
- Export PDF des tableaux : avec le moteur de documents (module 08, Playwright/Chromium côté serveur).

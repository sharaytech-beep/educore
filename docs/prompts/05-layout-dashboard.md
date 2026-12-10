# Prompt 05 — Layout, navigation dynamique, tableau de bord v1

Référence : PRD §5 et §9.

## À construire
1. **Layout du back-office** : sidebar repliable générée depuis un registre (`module → entrées de menu → permission requise`), filtrée selon les modules activés de l'établissement et les permissions de l'utilisateur. Header avec sélecteur d'établissement et de campus (si l'utilisateur en a plusieurs), sélecteur d'année académique, recherche globale (Ctrl+K), cloche de notifications (vide pour l'instant mais branchée) et menu profil. Responsive, avec la sidebar en tiroir sur mobile.
2. **Registre des modules (version minimale)** : tables `modules` et `institution_modules`, avec un seed des 20 modules du PRD. Un module désactivé disparaît du menu, et son API renvoie 403 `MODULE_DISABLED`. Les données sont conservées. L'administration complète viendra au module 19.
3. **Composants `packages/ui`** : `DataTable` (pagination, tri et filtres serveur, sélection, export), `KpiCard`, `PageHeader`, `EmptyState`, `ConfirmDialog`, `FormStepper`, `StatusBadge`, `MoneyDisplay` (format FCFA : `500 000 FCFA`), `DateDisplay` (fr-SN).
4. **Tableau de bord directeur v1** : endpoint `/dashboard/summary` qui renvoie seulement les indicateurs dont les données existent déjà (effectifs par formation et par niveau, années, utilisateurs). Les autres cartes apparaîtront au fil des modules. **Aucune valeur codée en dur.**

## Tests
Menu filtré selon les permissions, module désactivé → 403 sur l'API, test e2e Playwright de connexion → tableau de bord.

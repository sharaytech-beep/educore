# Module 23a — Ressources humaines

Référence : PRD (extensions, RH) ; prompt `docs/prompts/21-23-extensions.md` ; décision D-93
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 23a ») ; permissions : `PERMISSIONS.md`
(« Ressources humaines », `hr.*`).

## 1. Ce que fait le module

- **Personnel** (`/rh`) : fiches du personnel administratif et enseignant, matricule `EMP-0001` attribué par la
  numérotation de l'établissement, poste, département, coordonnées, personne à prévenir. Une fiche peut être reliée à
  un **compte EDUCORE** (l'employé demande alors ses congés lui-même) et à une **fiche enseignant** (module 09). Liste
  avec recherche, filtres (statut, poste), tri et export Excel.
- **Statut** : en poste, suspendu, sorti (date et motif obligatoires). Une fiche n'est jamais supprimée.
- **Contrats** : CDI, CDD (date de fin obligatoire), stage, prestation ; heures par semaine ; contrat signé joint
  (chiffré). Deux contrats d'un même employé ne se chevauchent jamais (contrainte PostgreSQL). Le **salaire brut**
  n'est lu et modifié qu'avec `hr.payroll.manage`.
- **Absences** hors congés (justifiée ou non, justificatif facultatif) et **dossier RH** (pièce d'identité, diplômes,
  attestations…) : fichiers chiffrés au repos, servis par l'API après contrôle des droits.
- **Congés** :
  - types paramétrables (créés à la première consultation : congé annuel 24 j, maladie avec justificatif, maternité
    98 j avec justificatif, événement familial 10 j, sans solde) ;
  - jours fériés de l'établissement (bouton « Ajouter les fêtes à date fixe », les fêtes religieuses se saisissent
    chaque année) ;
  - décompte en **jours ouvrés** (lundi à vendredi, hors jours fériés), aperçu en direct dans le formulaire ;
  - **solde annuel** vérifié sous verrou de l'employé (deux demandes simultanées ne dépassent pas le droit), un congé à
    cheval sur deux années compte sur chacune ;
  - deux demandes en cours ou accordées ne se chevauchent pas ;
  - **décision** par `hr.leave.approve`, jamais par le demandeur lui-même ; un refus exige un motif ; l'employé est
    prévenu (notification interne et e-mail, événement `hr.leave_decided`, modèle modifiable au module 16) ;
  - annulation : demande en attente (par l'employé ou les RH), congé accordé à venir (par l'employé) ou accordé (RH).
    La trace de la décision (qui, quand) est conservée.
  - **Mes congés** (`/mes-conges`) : soldes, demande, suivi, pour tout membre qui a `hr.leave.request` et une fiche.
  - **Désactivation** : l'établissement peut fermer les congés seuls (Établissement › Modules › « Congés », D-109).
- **Rémunérations** (`/rh/remunerations`) : par mois, « Reprendre les salaires des contrats » (une fois par employé,
  relançable sans doublon), primes et retenues saisies, clôture (le mois ne se modifie plus), export Excel
  (synthèse et détail) pour le logiciel de paie ou le comptable. EDUCORE **ne calcule ni cotisations ni impôt** : le
  solde « gains − retenues » est indicatif (D-93).
- **Réglages** (`/rh/reglages`) : postes, jours fériés, types de congé.

## 2. Rôle et permissions

Rôle sensible **Responsable RH** (`hr_manager`, MFA obligatoire), ajouté aux établissements existants par la migration.

| Permission           | Direction | RH  | Comptable | Autres membres du personnel |
| -------------------- | --------- | --- | --------- | --------------------------- |
| `hr.employee.read`   | ✅        | ✅  |           |                             |
| `hr.employee.manage` | ✅        | ✅  |           |                             |
| `hr.leave.request`   | 🔒 soi    | 🔒  | 🔒        | 🔒 (enseignant, scolarité…) |
| `hr.leave.approve`   | ✅        | ✅  |           |                             |
| `hr.payroll.manage`  | ✅        | ✅  |           |                             |
| `hr.payroll.export`  | ✅        | ✅  | ✅        |                             |

## 3. Données

`hr_positions`, `employees`, `employment_contracts`, `employee_absences`, `employee_documents`, `leave_types`,
`public_holidays`, `leave_requests`, `payroll_periods`, `payroll_items` : toutes avec `institution_id` et RLS.
Contraintes : sortie ⇔ date de sortie, contrats sans chevauchement (`EXCLUDE USING gist`), congés en cours ou
accordés sans chevauchement, décision horodatée pour un congé accordé ou refusé, montants entiers FCFA > 0, mois au
format `AAAA-MM`, compte EDUCORE relié à une seule fiche. Migrations `20261228100000_hr` et
`20261228110000_hr_leave_cancel`.

## 4. Tests

- Règles (`hr.rules.spec.ts`, 9 tests) : jours ouvrés, jours fériés, congé à cheval sur deux années, solde, contrat en
  cours, bornes d'un mois.
- Intégration (`hr.integration.spec.ts`, 18 tests) : fiches numérotées, poste en double, compte relié deux fois,
  choix du formulaire limités à l'établissement, CDD sans fin, contrats qui se chevauchent, sortie avec date et motif,
  permissions (enseignant, comptable), types par défaut, jours fériés, décompte en jours ouvrés, solde insuffisant,
  chevauchement de congés, justificatif obligatoire, période sans jour ouvré, sans fiche employé, auto-décision
  refusée, refus sans motif, notification de la décision, double décision, annulation, reprise des salaires sans
  doublon, primes et retenues, montant négatif, clôture, export du comptable, **isolation A/B (404)**, module
  désactivé (données conservées), sans session (401).
- Vérifié à l'écran (13/12/2026) : réglages, création d'une fiche en deux étapes, contrat, demande de l'enseignant,
  décision, notification, rémunérations du mois.

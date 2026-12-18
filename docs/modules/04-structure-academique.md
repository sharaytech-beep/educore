# Module 04 — Structure académique

Référence : PRD §6.4, §7 et §8.4 ; prompt `docs/prompts/04-structure-academique.md` ; décisions D-20 à D-23
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 04 ») ; permissions : `PERMISSIONS.md` §3.3.

## 1. Ce que fait le module

Menu **Scolarité → Filières et classes** (`/academique`), six onglets :

- **Filières et classes** (D-110) : filières, niveaux, classes et effectifs de l'année. Création en une fois
  (`POST /programs/setup`), import Excel (`GET /programs/import/template`, `POST /programs/import`, `apply=false` pour
  l'aperçu), changement de type (`POST /programs/:id/format`), noms modifiables sur place, désactivation. Règles pures dans `program-setup.ts`, testées dans
  `program-setup.spec.ts`.
- **Diplômes et niveaux** (`/academique/diplomes`) : arborescence diplômes → formations → niveaux. Un diplôme fixe le système (LMD,
  classique, modulaire) et le découpage d'un niveau (ex. 2 semestres). Une formation a ses niveaux (L1, L2…) et ses
  spécialités. Archivage et restauration ; aucun élément utilisé n'est supprimé.
- **Maquettes** (`/academique/maquettes`) : une maquette par formation (et spécialité) et par année. Éditeur
  niveaux → semestres → UE → matières, avec crédits, coefficients et heures CM/TD/TP/autres. Il signale une UE dont les
  crédits ne correspondent pas à ceux de ses matières. Duplication vers une autre année. Lecture seule si l'année est
  clôturée.
- **Matières** (`/academique/matieres`) : catalogue avec valeurs par défaut, filtres, export Excel. Modifier le catalogue
  ne change pas les maquettes existantes (valeurs figées, D-21).
- **Classes** (`/academique/classes`) : groupes d'une année (formation, niveau, spécialité, campus, capacité), filtrés
  par année et formation. Ils servent de portée aux rôles (module 03) et aux modules 07, 09, 10, 11 et 12.
- **Règles de calcul** (`/academique/regles`) :
  - règles en vigueur et leur portée ;
  - création depuis un modèle (LMD avec compensation, LMD sans compensation, classique) ;
  - modification = nouvelle version avec motif obligatoire, historique, retrait ;
  - « règle applicable » à une formation pour une année ;
  - **simulateur** : notes fictives sur une maquette → moyennes, crédits, statut de chaque UE et semestre, décision,
    explication pas à pas.
  - rattrapage : meilleure des deux notes, remplacement, note de rattrapage plafonnée (meilleure des deux), ou
    **remplacement plafonné** (la note de rattrapage remplace la première, même plus basse, sans dépasser le plafond) ;
  - moyenne annuelle : périodes pondérées comme les UE (défaut) ou **moyenne simple des semestres**.

La recherche Ctrl+K trouve les formations, les matières et les classes. Le tableau de bord affiche le nombre de
formations (et de matières au catalogue), les classes de l'année de travail et la répartition des formations par diplôme.

**Intitulés d'une formation (D-102).** Maquette › « Intitulés » : `GET /programs/:id/labels` donne la liste des
codes de la formation (toutes années, chacun une fois) à compléter, avec la colonne « Nouveau code » proposée pour les
UE importées avec un simple numéro ; `POST /programs/:id/labels` (fichier, `apply=false` pour l'aperçu, `true` pour
enregistrer) renomme UE, lignes de maquette et fiches du catalogue encore nommées par leur code, même sur une année
clôturée, puis publie `academics.labels_renamed` (structure figée des délibérations corrigée par le module 13). Règles
dans `curriculum-labels.ts` (pures, testées dans `curriculum-labels.spec.ts`), API testée dans
`academics.integration.spec.ts` (aperçu, toutes années, catalogue, audit, isolation 404, refus 403).

## 2. Règles et où elles sont garanties

| Règle                                                             | Garantie                                                                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Codes uniques par établissement, sans tenir compte des majuscules | Index uniques partiels (hors archivés / supprimés) → `409 CODE_TAKEN`                                             |
| Une maquette par formation, spécialité et année                   | Index unique sur `COALESCE(specialization_id)` → `409 CURRICULUM_EXISTS`                                          |
| Maquette d'une année clôturée en lecture seule                    | `CurriculaService` → `409 ACADEMIC_YEAR_CLOSED`                                                                   |
| Valeurs d'une maquette figées                                     | `curriculum_subjects` copie code, intitulé, coefficient, crédits et heures                                        |
| UE dans le découpage du diplôme                                   | `422 PERIOD_OUT_OF_RANGE` ; réduire le découpage déjà utilisé → `409 PERIODS_IN_USE`                              |
| Classe cohérente (niveau et spécialité de sa formation)           | `422 INCONSISTENT_STRUCTURE`                                                                                      |
| Règle versionnée, jamais modifiée ni supprimée                    | Triggers `grading_rules_immutable` et `grading_rules_no_delete` ; une seule version en vigueur par portée (index) |
| Règle applicable = la plus précise                                | `GradingRulesService.resolve` (ordre D-23)                                                                        |
| Calcul exact, paramétré en base                                   | Moteur pur sur rationnels (`packages/shared/src/grading`), configuration validée par `gradingConfigSchema`        |
| Isolation                                                         | Extension Prisma + RLS sur les 10 tables ; autre établissement → 404                                              |
| Traçabilité                                                       | Créations, modifications, archivages, duplications, versions et retraits de règles écrits dans `audit_logs`       |

## 3. Tables

`degrees`, `programs`, `specializations`, `levels`, `subjects`, `curricula`, `teaching_units`, `curriculum_subjects`,
`classes`, `grading_rules` (migration `20261211150000_structure_academique`, détail dans `docs/database/DATABASE.md`).

## 4. Tests

- **Moteur** (`packages/shared/src/grading/engine.test.ts`, 24 tests) :
  - LMD : compensation à chaque niveau, plancher, note éliminatoire, capitalisation, passage avec dettes ;
  - système classique ;
  - composantes manquantes et rattrapage ;
  - arrondis exacts (pas d'erreur flottante) et notes invalides.
- **Validation** (`packages/validation/src/academics.test.ts`) : modèles valides ; règles incohérentes refusées (seuil
  au-dessus du barème, plafond manquant, formation absente) ; numérotation des périodes.
- **Intégration** (`apps/api/src/modules/academics/__tests__`, 16 tests sur PostgreSQL avec RLS) :
  - structure et archivage ;
  - catalogue et export ;
  - maquette, duplication indépendante, année clôturée, découpage ;
  - classes cohérentes et portée « classe » d'un rôle ;
  - versions, immuabilité en SQL direct, résolution, simulation ;
  - **isolation A/B (404)** et **permissions (403)**.
- **e2e** (`tests/e2e/specs/structure-academique.spec.ts`) : parcours de la structure jusqu'à la maquette, calcul dans
  le simulateur.

## 5. Données de démonstration

`pnpm db:seed` crée, pour chaque établissement de démonstration :

- une Licence LMD en 2 semestres et la formation « Licence Génie logiciel » (L1 à L3) ;
- 12 matières, la maquette L1 2026-2027 (6 UE, 60 crédits) et la classe « GL L1 groupe A » ;
- la règle « LMD avec compensation » de l'établissement.

## 6. Reste à faire / dépendances

- Régler la vraie règle d'IUP-Santé quand son règlement des études sera connu (question ouverte 4), puis la faire
  valider par la direction des études avec le simulateur. Règle déduite du fichier « P2223LSIO-I_Relevés de notes »
  et vérifiée sur la promotion 2022-2025 avec le moteur (5 491 notes d'UE sur 5 496, toutes les décisions annuelles
  identiques ; écarts = cellules erronées du fichier) :
  - EF = moyenne des EC pondérée par leurs crédits (« - » compte 0), ES noté une fois par UE ;
  - note de l'UE = 40 % EF + 60 % ES, sans arrondi intermédiaire ; rattrapage d'UE : remplacement plafonné à 10 ;
  - UE validée à 10, sans compensation entre UE ; semestre validé si toutes ses UE le sont ;
  - moyenne du semestre pondérée par un coefficient d'UE distinct des crédits ; moyenne annuelle = moyenne simple ;
  - année : 60 crédits = admis d'office, au moins 70 % = passage conditionnel (pas en L3), sinon redoublement.
- Module 12 : enregistrer, avec chaque résultat, l'identifiant de la version de règle utilisée.
- Modules 07, 09 et 10 : utiliser les classes et maquettes (inscriptions, affectations, emplois du temps).

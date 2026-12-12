# Module 18 — Reporting et statistiques

Référence : PRD §5 (tableau de bord du directeur) et module Reporting ; prompt `docs/prompts/18-reporting.md` ;
décisions D-79 à D-82 (`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 18 ») ; permissions :
`PERMISSIONS.md` (`reporting.*`).

## 1. Ce que fait le module

- **Service d'indicateurs** : chaque module déclare ses indicateurs (D-79) ; le reporting les assemble selon les
  permissions et les modules activés, applique les filtres, met en cache les calculs coûteux (D-80) et exporte.
- **Rapports** `/rapports` : onglets Administratif, Pédagogique, Financier (selon les permissions) et Comparatifs
  annuels. Filtres dans l'adresse (année, campus, formation, niveau, période), partageables. Chaque chiffre affiche
  l'écart avec l'année précédente ; chaque graphique a sa vue « Données » (tableau). Exports Excel (une feuille par
  tableau) et PDF.
- **Tableau de bord du directeur** (page d'accueil) : cartes lues en base, personnalisables par utilisateur
  (ajouter, retirer, ordonner, revenir aux cartes par défaut), calendrier de l'année, actualisation.
- **Comparatifs annuels** : 2 à 6 années, à périmètre identique, tableau et graphique par indicateur, exports.

## 2. Indicateurs

| Catégorie       | Indicateurs                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administratif   | inscrits, nouveaux inscrits, actifs, diplômés, répartition par formation / niveau / sexe / campus, évolution des inscriptions, candidatures, en attente, taux d'admission, candidatures par statut et par formation |
| Pédagogique     | taux de réussite et d'échec (D-81), décisions de jury, taux de validation des périodes, moyennes par classe et par matière, taux d'abandon, taux de présence, présence par mois et par classe                       |
| Financier       | chiffre d'affaires, encaissé, encaissé du mois, impayés, en retard, taux de recouvrement, encaissements par mois, par mode de paiement, par type de frais, par formation (D-82)                                     |
| Tableau de bord | en plus : activités récentes (inscriptions, paiements, décisions, journal d'audit), formations, classes, campus, salles, utilisateurs actifs                                                                        |

Chaque indicateur porte la permission de son module (par exemple `finance.report.read`) ; un rapport exige en plus
`reporting.<catégorie>.read`. Un filtre qu'un indicateur ne sait pas appliquer est signalé (« filtres ignorés »).

## 3. Données

`report_cache` (cache, D-80) et `dashboard_layouts` (cartes choisies). Aucune donnée codée en dur : tout est calculé
en SQL agrégé, filtré par `institution_id` et soumis à la RLS.

## 4. Tests

- Intégration (`reporting.integration.spec.ts`, 15 tests) : valeurs exactes sur un jeu connu (effectifs, admissions,
  réussite, moyennes, présence, finances, filtre de formation, comparatif), exports, indicateurs masqués sans
  permission ou module désactivé, tableau de bord par défaut et personnalisé, isolation entre établissements.
- Règles (`reporting.rules.test.ts`, 7 tests) : année précédente, clés de cache, filtres ignorés, cartes.
- Charge (`reporting.perf.spec.ts`, avec `PERF=1`) : 10 000 étudiants, plus de 100 000 opérations, tableau de bord
  recalculé sans cache en moins de 2 s.

## 5. Reste à faire

- Réponses sur les définitions D-81 et D-82.
- Indicateurs des modules à venir (bibliothèque, stages, etc.) : ils se déclarent dans leur module.

# Prompt 18 — Reporting et statistiques

Référence : PRD Module 19 et §5.

## À construire
1. **Service d'indicateurs** : chaque indicateur est déclaré (code, libellé, module source, permission requise, filtres supportés : année, campus, formation, niveau, période). Calculs SQL agrégés côté serveur. Vues matérialisées ou tables de cache rafraîchies par un job pour les gros volumes.
2. **Indicateurs administratifs** : effectifs total, nouveaux, actifs, diplômés ; candidatures ; taux d'admission ; répartition par filière, niveau et sexe.
3. **Indicateurs pédagogiques** : taux de réussite et d'échec, moyennes par classe et par matière, taux de présence, d'abandon et de validation des semestres.
4. **Indicateurs financiers** : chiffre d'affaires scolaire, encaissé, restant dû, taux de recouvrement, répartition, évolution mensuelle.
5. **Tableau de bord directeur complet** (PRD §5) : KPI, graphiques Recharts (évolution des inscriptions, répartition par formation et par niveau, recettes mensuelles, résultats), activités récentes. Personnalisable : l'utilisateur choisit et ordonne ses cartes parmi celles qu'il a le droit de voir.
6. Comparatifs annuels et exports Excel et PDF de chaque rapport.

## Tests
Exactitude des calculs sur un jeu de données de test connu, indicateurs masqués sans permission, performance (seed de 10 000 étudiants et 100 000 opérations : tableau de bord en moins de 2 s), isolation tenant.

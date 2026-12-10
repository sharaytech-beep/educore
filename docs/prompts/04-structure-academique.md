# Prompt 04 — Structure académique paramétrable

Référence : PRD Module 04 (§4.1 à 4.6). **Ne pas imposer une structure unique** : un BTS, une Licence LMD et un certificat court doivent cohabiter.

## Modèle (à concevoir avec soin, puis à faire valider avant de coder)
- `degrees` (BTS, Licence, Master, certificat… avec type de système : LMD, classique, modulaire).
- `programs` (formations : type universitaire, professionnelle, continue, alternance…, rattachées à un département et à un diplôme).
- `specializations` (spécialités), `levels` (L1, L2, 1re année…), `classes` (groupe, cohorte d'une année académique, capacité).
- `teaching_units` (UE : code, crédits, période), `subjects` (matières / éléments constitutifs : code, intitulé, volume horaire, coefficient, crédits, types de cours CM/TD/TP/stage/projet/séminaire).
- `program_subjects` : maquette pédagogique **versionnée par année académique**. Modifier la maquette de 2027 ne doit pas changer l'historique de 2026.
- `grading_rules` : règles de calcul **en base**, par diplôme, formation ou année. Barème, mode de calcul de la moyenne d'une matière et d'une UE, seuil de validation, compensation (entre matières, entre UE, au sein du semestre), capitalisation des crédits, règles de passage. Format : JSON validé par un schéma Zod, avec un champ de version.

## Interface
Arborescence navigable Diplôme → Formation → Niveau → Semestre → UE → Matières. Duplication d'une maquette d'une année sur l'autre. Écran de configuration des règles de calcul, avec un **simulateur** : on saisit des notes fictives et on voit le résultat (utile pour valider les règles avec la direction des études).

## Tests
Moteur de règles : tests unitaires exhaustifs (LMD avec compensation, sans compensation, classique avec coefficients), versionnage de la maquette, isolation tenant.
Place le moteur de calcul dans `packages/shared/grading` sous forme de fonctions pures. Il sera réutilisé au module 13.

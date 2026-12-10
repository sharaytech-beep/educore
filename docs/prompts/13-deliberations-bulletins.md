# Prompt 13 — Délibérations, bulletins, relevés

Référence : PRD §8.5, §8.6, §4.4 (LMD). **Scénarios d'acceptation 5 et 6.**

## À construire
1. **Workflow de délibération** (`deliberations`) en machine à états : saisie → vérification → clôture de la saisie → calcul → préparation → réunion du jury → décision → validation officielle → publication. Chaque transition a une permission dédiée et est auditée.
2. **Calcul** : moyennes par matière, UE, semestre et année ; crédits acquis ; compensation et capitalisation selon les `grading_rules` ; proposition automatique de décision (admis, mention, ajourné, rattrapage, redoublement, validation conditionnelle).
3. **Jury** : composition, écran de délibération (tableau classe × UE avec mise en évidence des cas limites), décision modifiable par le jury avec un motif (points de jury tracés), procès-verbal.
4. **Verrouillage** (`deliberation_results`) : après validation officielle, les résultats et les notes sont figés et historisés. Une réouverture exceptionnelle exige une permission spéciale, un motif et un audit.
5. **Publication** : les résultats deviennent visibles sur les portails (module 17) et l'événement `results.published` est émis.
6. **Documents** (via le module 08) : bulletin, relevé de notes, PV, listes des admis et ajournés, attestation de réussite, générés **à partir des notes réellement enregistrées**, en lot par classe.
7. Réinscription en masse : proposer le niveau suivant selon la décision (branchement au module 07).

## Tests
Cas LMD complets (compensation intra-UE, intra-semestre, capitalisation, dettes de crédits), verrouillage après validation, bulletin PDF conforme aux notes, scénarios 5 et 6 en e2e, isolation tenant.

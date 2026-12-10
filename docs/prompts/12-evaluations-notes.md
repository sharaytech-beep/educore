# Prompt 12 — Évaluations, examens et saisie des notes

Référence : PRD Module 08 (§8.1 à 8.4) et §8 (règles 7 et 8).

## À construire
1. **Évaluations** (`assessments`) : matière, classe, période, type (devoir, interrogation, examen, TP, exposé, projet, contrôle continu, évaluation de stage), barème (`grade_scales` : /10, /20, /100, %, ou échelle non numérique A/B/C/acquis…), coefficient ou poids, date, statut (brouillon → saisie ouverte → saisie close → validée).
2. **Sessions d'examen** (`exam_sessions`) : normale ou rattrapage, matières, planning, salles, surveillants, listes de candidats (`exam_candidates` : inscrits, avec une option pour exclure ceux qui ne sont pas à jour de paiement, paramétrable et désactivée par défaut), feuilles d'émargement en PDF, convocations.
3. **Saisie des notes** (`grades`, `Decimal`) : grille type tableur pour l'enseignant (navigation au clavier, sauvegarde automatique, absent/dispensé distinct de 0, import Excel). Seul l'enseignant affecté peut saisir. Contrôle de la plage selon le barème.
4. **Verrouillage** : après validation (par le responsable habilité), la note est verrouillée. Toute correction passe par une **demande de correction** (ancienne note, nouvelle note, motif, auteur, validateur) historisée dans `grade_corrections`.
5. **Calcul des moyennes** : utilise **exclusivement** le moteur `packages/shared/grading` et les `grading_rules` du module 04. Aucune formule dans ce module. Moyennes recalculées et mises en cache (table de résultats avec la version de la règle utilisée).
6. Onglet « Notes » de la fiche étudiant ; vue enseignant « notes à saisir ».

## Tests
Barèmes et conversions, note verrouillée non modifiable via l'API, correction tracée, moyennes conformes aux règles configurées (scénario 5, première partie), accès limité à l'enseignant affecté, isolation tenant.

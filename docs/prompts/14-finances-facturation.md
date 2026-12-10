# Prompt 14 — Finances : frais, facturation, remises

Référence : PRD Module 09 (§9.1, 9.2, 9.5, 9.9) et §8 (règles 4 à 6).

## Principes
- Montants en **entiers FCFA**. Jamais de `Float`. Helpers `packages/shared/money`.
- Toutes les opérations dans des transactions. Pas de suppression : on annule avec un motif.
- Une facture émise n'est jamais modifiée directement : correction par **avoir** (facture négative liée) puis nouvelle facture.

## À construire
1. **Grilles tarifaires** (`fee_structures`, `fee_items`) : par formation, niveau, année, catégorie d'étudiant et type d'inscription. Types de frais : dossier, inscription, scolarité, examen, stage, soutenance, diplôme, autres configurables. Plans d'échéances par défaut associés (intégral, 2 tranches, 3 tranches, personnalisé), avec leurs dates.
2. **Facturation automatique** : à l'inscription (événement `enrollment.created`), génération de la facture selon la grille, avec ses lignes (`invoice_lines`) et son échéancier. Facturation manuelle aussi possible. Numérotation sans trou via le service de numérotation. Statuts : brouillon, émise, partiellement payée, payée, en retard, annulée.
3. **Remises** (`discounts`, `scholarships`) : bourse, réduction, remise commerciale, exonération, prise en charge entreprise ou organisme (avec tiers payeur). Chaque remise a un justificatif et un workflow de validation selon un seuil de montant configurable.
4. **Avoirs et annulations** avec motif obligatoire et audit.
5. Onglet « Finances » de la fiche étudiant : factures, échéances, remises, solde.

## Tests
Génération correcte selon la grille, remises appliquées, avoir, facture payée non modifiable, numérotation concurrente, arrondis (aucun), isolation tenant.

# Module 14 — Finances : frais, facturation, remises

Référence : PRD Module 09 (§9.1, 9.2, 9.5, 9.9) et §8 (règles 4 à 6) ; prompt `docs/prompts/14-finances-facturation.md` ;
décisions D-58 à D-61 (`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 14 ») ; permissions :
`PERMISSIONS.md` §3.11.

## 1. Ce que fait le module

Menu **Finances → Facturation** (`/finances`), avec les onglets Factures, Remises et bourses, Grilles tarifaires, Tiers
payeurs et Réglages (selon les droits). Montants en FCFA entiers, sans décimales.

### Grilles tarifaires (`/finances/grilles`)

- Par année, et au choix par formation, niveau, catégorie d'étudiant et types d'inscription.
- Frais typés (dossier, inscription, scolarité, examen, stage, soutenance, diplôme, autres types créés par
  l'établissement). Un frais « non échelonné » (dossier, inscription) est exigé en entier à la première échéance.
- Plans d'échéances : intégral, 2 ou 3 tranches (boutons), ou personnalisé ; parts en pourcentage et dates limites ;
  un plan par défaut. Duplication d'une grille.

### Facturation

- **Automatique à l'inscription** (D-60) : la grille active la plus précise est appliquée avec son plan par défaut ; la
  facture est émise aussitôt (ou laissée en brouillon selon les réglages). Pas de grille correspondante : pas de
  facture automatique.
- **Depuis la fiche de l'étudiant** : « Facturer l'inscription » (grille la plus précise ou choisie, plan au choix).
- **Manuelle** : lignes libres (type de frais facultatif, quantité, prix unitaire), payeur (l'étudiant ou un tiers),
  une échéance au délai des réglages ou un échéancier personnalisé dont la somme doit égaler le total.
- **Émission** : numéro définitif sans trou (séquence « Factures » de l'établissement), puis la facture est figée.
- Statuts : brouillon, émise, partiellement payée, **en retard** (échéance dépassée non réglée, D-58), payée, annulée.
- PDF de chaque facture ou avoir ; export Excel et PDF de la liste filtrée.

### Avoirs et annulations (D-59)

- **Avoir** : motif obligatoire, au plus le reste dû, numéroté (séquence « Avoirs »). Il allège les dernières
  échéances. Une facture payée ne reçoit plus d'avoir (un remboursement passera par le module 15).
- **Annuler** : un brouillon est annulé sans numéro ; une facture émise sans paiement est annulée par un avoir du reste
  dû. Refusé si des paiements y sont affectés.

### Remises et bourses (D-61)

- Depuis la facture : bourse, réduction, remise commerciale, exonération ou prise en charge par un tiers payeur ; en
  montant ou en pourcentage (sur toute la facture ou un type de frais) ; justification obligatoire, pièce jointe
  facultative.
- Sous le seuil des réglages : appliquée tout de suite. À partir du seuil : en attente, validée ou refusée par un
  second responsable (jamais le demandeur) dans **Remises et bourses**.
- Appliquée : ligne de remise sur un brouillon, avoir sur une facture émise. Prise en charge : en plus, facture du même
  montant adressée au tiers payeur.

### Fiche étudiant → onglet Finances

Facturé, avoirs et remises, reste dû, montant en retard ; factures et avoirs ; échéances à venir et en retard ;
remises. La **catégorie tarifaire** se choisit dans le parcours du dossier (liste des réglages). L'étudiant et le
parent voient leurs factures émises (jamais les brouillons ni les remises).

## 2. Données

| Table                   | Rôle                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------- |
| `finance_settings`      | Seuil des remises, facturation et émission automatiques, catégories, délai, pied de facture    |
| `fee_types`             | Types de frais (usuels créés d'office, archivage)                                              |
| `fee_structures`        | Grilles (portée : année, formation, niveau, catégorie, types d'inscription)                    |
| `fee_items`             | Frais d'une grille (montant, échelonné ou non)                                                 |
| `fee_installment_plans` | Plans d'échéances d'une grille (étapes : libellé, date, part en points de base)                |
| `third_party_payers`    | Tiers payeurs                                                                                  |
| `invoices`              | Factures et avoirs : numéro, statut, total, payé, crédité, liens (inscription, grille, remise) |
| `invoice_lines`         | Lignes (frais, remise négative, avoir)                                                         |
| `invoice_installments`  | Échéances (somme = total)                                                                      |
| `discounts`             | Remises : type, montant ou taux, justification, pièce, statut, décision                        |

Garde-fous en base : montants `bigint` et `CHECK` (positifs, payé + crédité ≤ total, ligne = quantité × prix) ;
facture jamais supprimée, figée dès l'émission, lignes et échéances modifiables seulement en brouillon (déclencheurs) ;
remise jamais supprimée ; une facture automatique vivante par inscription (index unique partiel) ; numéro unique par
établissement ; RLS sur toutes les tables. Toutes les opérations financières se font dans une transaction, avec un
verrou de ligne sur la facture (avoirs, remises, émission).

## 3. Permissions

`finance.fee_structure.manage` (grilles, réglages, types de frais), `finance.invoice.read` (lecture ; étudiant et
parent : leurs factures émises), `finance.invoice.create` (factures, tiers payeurs, exports, lecture des grilles),
`finance.invoice.cancel` (avoirs, annulations), `finance.discount.request`, `finance.discount.approve`. Le module se
désactive par l'établissement (registre des modules) sans perte de données.

## 4. Événements

Consommé : `students.enrollment_created` (émis par le module 07 à chaque inscription). Émis : `finance.invoice_issued`,
`finance.invoice_cancelled`, `finance.credit_note_issued` (relances et notifications, module 16).

## 5. Tests

- Règles (`finance.rules.spec.ts`) : répartition sans perte, échéancier (frais non échelonnés), réduction en fin
  d'échéancier, imputation des avoirs et des paiements, retards, statuts, pourcentages, seuil, choix de la grille.
- Intégration (`finance.integration.spec.ts`, PostgreSQL) : paramétrage et refus (parts ≠ 100 %, décimales, catégorie
  inconnue) ; facture automatique selon la grille la plus précise (montants des échéances exacts, retard, pas de
  double facture) ; grille par catégorie ; remise sous le seuil (avoir), au-delà (second validateur, refus de
  l'auto-validation), remise supérieure au reste dû ; prise en charge (facture au tiers) ; brouillon, échéancier
  contrôlé, modification, émission, verrou, PDF ; avoir limité au reste dû, annulation ; brouillon annulé sans
  numéro ; facture payée non modifiable (API et déclencheurs) ; numérotation concurrente ; fiche étudiant (personnel
  et étudiant) ; exports ; isolation entre établissements ; refus par permission.
- e2e (`finances.spec.ts`) : facture manuelle en brouillon, onglet Finances de la fiche, annulation motivée ; écrans
  des grilles, remises, tiers payeurs et réglages.

## 6. Démonstration

`pnpm demo:iup` crée en plus, une seule fois, la grille « LSIO 3 — tarif de démonstration (montants fictifs) »
(dossier 25 000, inscription 150 000, scolarité 1 200 000 FCFA en 3 tranches), facture chaque étudiant de L3 inscrit,
applique une réduction de 50 000 FCFA (avoir) et laisse une bourse de 25 % en attente de validation. Ces montants
sont fictifs : la vraie grille d'IUP-Santé et son modèle de facture restent à recevoir (question 15).

## 7. Reste à faire

- Paiements, échéanciers réglés, caisse, reçus, remboursements et trop-perçus : module 15 (`paid_amount` et le statut
  « partiellement payée / payée » y seront tenus).
- Relances des échéances en retard et notifications d'émission : module 16. Portail étudiant : module 17.
- À valider avec le client : seuil de remise par défaut (100 000 FCFA), second seuil réservé au DG (D-61), catégories
  tarifaires d'IUP-Santé.

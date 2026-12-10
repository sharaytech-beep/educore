# Prompt 15 — Finances : paiements, échéanciers, impayés, caisse, reçus

Référence : PRD §9.3, 9.4, 9.6 à 9.9 et §11. **Scénario d'acceptation 3.**

## À construire
1. **Paiements** (`payments`, `payment_allocations`, `payment_methods`) : espèces, virement, chèque, Wave, Orange Money, Free Money, autres configurables. Référence unique. Un paiement est affecté à une ou plusieurs factures ou échéances, et **le total affecté ne dépasse jamais le reste dû** (contrôle en transaction avec verrou de ligne). Le trop-perçu devient un crédit étudiant explicite.
2. **Reçu** généré automatiquement (module 08) avec QR de vérification.
3. **Scénario 3 exact** : facture de 500 000, paiement de 200 000 → facturé 500 000 FCFA, payé 200 000 FCFA, solde 300 000 FCFA, reçu généré. Test e2e dédié.
4. **Mobile money** : couche `infrastructure/integrations/payments` avec une interface commune `PaymentProvider` (initier, vérifier le statut, traiter le webhook). Adaptateurs Wave et Orange Money via leurs **API officielles**. Validation de la signature du webhook, idempotence par identifiant de transaction, **confirmation côté serveur uniquement** (jamais sur la foi du retour navigateur), table `payment_provider_events` pour tout journaliser. Sans clés d'API, l'adaptateur est désactivé et le dit clairement : **ne pas simuler un paiement réussi**.
5. **Annulation et remboursement** (`refunds`) : motif, validation, trace. Aucune suppression.
6. **Impayés** : liste des débiteurs (montants, échéances dépassées, jours de retard), relances manuelles et automatiques (job BullMQ planifié, historique des relances), événement `payment.overdue` pour le module 16.
7. **Caisse** (`cash_registers`, `cash_transactions`) : ouverture avec fond de caisse, recettes en espèces liées aux paiements, dépenses autorisées, clôture avec comptage, écart, journal de caisse en PDF. Un caissier ne peut pas encaisser sans caisse ouverte.
8. **Tableaux financiers** : recettes par jour, mois et an, total facturé, encaissé, restant dû, taux de recouvrement, répartition par mode de paiement et par formation, situation par étudiant. Exports Excel et PDF. Les KPI financiers sont ajoutés au tableau de bord directeur.

## Tests
Scénario 3, sur-affectation refusée, paiements concurrents sur la même facture, webhook rejoué (idempotence), signature invalide refusée, clôture de caisse avec écart, isolation tenant.

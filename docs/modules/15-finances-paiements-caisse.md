# Module 15 — Finances : paiements, caisse, impayés, reçus, remboursements

Référence : PRD Module 09 (§9.3, 9.4, 9.6 à 9.9) et §8 (règle 4) ; prompt `docs/prompts/15-finances-paiements-caisse.md` ;
décisions D-62 à D-68 (`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 15 ») ; permissions :
`PERMISSIONS.md` §3.11.

## 1. Ce que fait le module

Menu **Finances → Facturation et paiements** (`/finances`), onglets Paiements, Caisse, Impayés, Remboursements et
Tableaux en plus de ceux du module 14 (selon les droits). Montants en FCFA entiers.

### Paiements (`/finances/paiements`)

- Saisie au guichet : étudiant, mode (espèces, virement, chèque, Wave, Orange Money, Free Money, autres modes de
  l'établissement), montant, date, référence (obligatoire selon le mode), payeur, observations.
- Affectation **automatique** (échéances les plus anciennes d'abord, hors factures d'un tiers payeur) ou **choisie**
  facture par facture. Ce qui n'est pas affecté reste en **trop-perçu** (D-63) ; jamais plus que le reste dû d'une
  facture, même avec deux saisies simultanées.
- Bouton « Enregistrer un paiement » sur la fiche facture (montant proposé : le reste dû) et sur l'onglet Finances de
  la fiche étudiant (qui liste aussi les paiements et le trop-perçu).
- Fiche paiement : affectations (les libérations en négatif), reçu PDF avec QR, affectation du trop-perçu, demande de
  remboursement, **annulation motivée** (le paiement reste, marqué annulé ; reçu révoqué ; jamais supprimé).
- Liste filtrable (statut, mode, canal, trop-perçu), recherche, export Excel et PDF.

### Reçus (D-62)

Numéro = référence du paiement (séquence « Reçus »). Montant en chiffres et en lettres, affectations, mention de pied
de reçu des réglages, QR de vérification publique. Régénéré à la demande s'il manque.

### Caisse (`/finances/caisse`, D-66)

- Le caissier ouvre une session sur une caisse avec son fond ; les espèces saisies dans Paiements s'y inscrivent
  (impossible sans session ouverte) ; il saisit les dépenses autorisées (pas au-delà du solde) ; il clôture avec le
  montant compté : écart calculé, observation obligatoire en cas d'écart ; session figée ensuite. Journal PDF.
- Le superviseur (DG, comptable) crée et archive les caisses, voit toutes les sessions et leurs journaux, sans
  encaisser.

### Impayés et relances (`/finances/impayes`, D-68)

- Débiteurs : reste dû, montant échu, retard depuis la plus ancienne échéance dépassée, relances déjà envoyées ;
  filtres (échéance dépassée, retard minimum), tri, export Excel.
- Relance manuelle groupée (sélection) avec message facultatif : notification et e-mail à l'étudiant et à ses
  parents/tuteurs rattachés.
- Relances automatiques aux paliers des réglages (J+7 et J+30 par défaut), une par palier et par échéance ; événement
  `finance.payment_overdue` une fois par échéance. Historique des relances.

### Remboursements (`/finances/remboursements`, D-65)

Demande sur le trop-perçu d'un paiement (montant réservé), validation par un second responsable (jamais le
demandeur), versement (en espèces depuis la caisse ouverte), refus ou annulation motivés.

### Paiement en ligne (D-67)

- **Wave** (API Checkout) : « Payer en ligne » sur une facture ouvre la page Wave ; le paiement n'est enregistré
  qu'à la réception du webhook signé (ou de l'état confirmé par Wave), montant et devise contrôlés, sans doublon.
  Page de retour `/paiement/retour` qui interroge le serveur.
- **Orange Money** : indisponible tant que la spécification marchande et les clés ne sont pas fournies.
- État des opérateurs affiché dans Réglages ; clés dans `.env` (`WAVE_API_KEY`, `WAVE_WEBHOOK_SECRET`). L'URL du
  webhook à déclarer chez Wave : `https://<domaine>/api/v1/public/payments/webhooks/wave`.
- Le bouton n'apparaît qu'aux détenteurs de `finance.payment.pay_online` (étudiant, parent : portail du module 17).

### Paiements Mobile Money déclarés (`/finances/paiements-declares`, D-91)

- En attendant les clés des paiements en ligne : l'étudiant ou son tuteur paie au numéro marchand de l'école, puis
  clique « J'ai payé par Mobile Money » sur la facture (mode, montant, date, référence, capture d'écran obligatoire).
- Les consignes de chaque mode (numéro, nom du compte) se règlent dans Réglages › Modes de paiement.
- La déclaration reste « à vérifier » : aucun paiement n'existe tant que le service financier ne l'a pas comparée au
  relevé du compte marchand. Validée : paiement du canal « Mobile Money déclaré », reçu numéroté, notification ;
  le montant peut être corrigé. Refusée : motif visible et notification à l'étudiant.
- Garde-fous : total en attente ≤ reste dû, référence de transaction unique par mode, traitement unique sous verrou,
  capture chiffrée servie par l'API après contrôle des droits.

### Tableaux (`/finances/tableaux`)

Encaissé sur la période (net des remboursements), taux de recouvrement, reste dû, échu ; série par jour, mois ou
année ; répartition par mode et par filière ; export Excel et PDF. Le tableau de bord du directeur affiche trois
indicateurs (encaissé du mois, reste dû, recouvrement).

### Réglages

Relances automatiques (oui/non), paliers en jours, mention de pied de reçu ; modes de paiement (renommer, désactiver,
référence obligatoire, ajouter) ; état des opérateurs en ligne.

## 2. Données

Tables (RLS, `institution_id`) : `payment_methods`, `payments`, `payment_allocations`, `refunds`, `cash_registers`,
`cash_sessions`, `cash_transactions`, `payment_intents`, `payment_provider_events`, `payment_reminders`,
`overdue_notices`, `payment_declarations` (D-91). Garanties en base : pas de suppression de paiement, de remboursement ni de caisse ; champs d'un
paiement immuables, paiement annulé figé ; affectations, mouvements de caisse, événements et relances en ajout seul ;
`affecté + remboursé ≤ montant` ; session close figée ; une session ouverte par caisse et par caissier.

## 3. Tests

- Règles (14) : plan d'affectation, contrôle des affectations, libération, trop-perçu, solde théorique, retards,
  paliers, taux de recouvrement. Montant en lettres (19, `packages/shared`).
- Intégration (17) : scénario 3 (500 000 / 200 000 → 300 000 + reçu), sur-affectation refusée, paiements simultanés,
  annulation, caisse obligatoire pour les espèces, clôture avec écart, remboursement à deux personnes, webhook Wave
  (signature invalide, rejeu, montant), relances et retard, isolation entre établissements, permissions.
- Intégration (10, `payment-declarations.integration.spec.ts`) : consignes, capture obligatoire et format réel,
  mode non Mobile Money, date future, reste dû et déclarations en attente, référence unique, validation (paiement
  `declared`, facture en partie payée, double traitement refusé), refus motivé avec notification, isolation,
  permissions.
- e2e `paiements.spec.ts` : scénario 3 à l'écran, ouverture des écrans du module.
- Non couvert en e2e : la caisse (le seed n'a pas de compte comptable) — couverte par l'intégration.

## 4. Reste à faire

- Clés Wave réelles et déclaration du webhook ; spécification et clés Orange Money (question 6).
- SMS et WhatsApp pour les relances (module 16) ; lien des notifications vers le portail (module 17).
- Modèle de reçu de l'école s'il diffère du modèle générique (question 15).

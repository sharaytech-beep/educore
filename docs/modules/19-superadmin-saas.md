# Module 19 — Super Admin SaaS : établissements, offres, abonnements, modules

Référence : PRD §3.1, §6.4, §6.5 ; prompt `docs/prompts/19-superadmin-saas.md` ; décision D-85
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 19 ») ; permissions : `PERMISSIONS.md`
(`platform.*`).

## 1. Ce que fait le module

- **Console plateforme** `/admin-plateforme`, réservée au Super Admin (compte de plateforme, MFA obligatoire) :
  - **Établissements** : indicateurs agrégés (établissements actifs et suspendus, étudiants, utilisateurs, stockage,
    encaissements des abonnements, santé de la base), liste filtrable, création d'un établissement avec invitation
    de son directeur, fiche (consommation et limites, abonnements, modules, direction).
  - **Offres** : Starter, Pro, Enterprise… administrables (modules inclus, limites, prix mensuel et annuel en FCFA).
  - **Registre des modules** : version, dépendances, mise en maintenance pour tous les établissements.
  - **Journal de sécurité** : opérations hors établissement (actions du Super Admin, connexions et refus), sans
    contenu d'établissement.
- **Abonnements** : un seul en cours par établissement (essai ou actif), modules à la carte, paiements d'abonnement
  (virement, Wave, Orange Money, espèces, chèque) annulés avec un motif, jamais supprimés.
- **Limites appliquées côté serveur** : étudiants, campus, utilisateurs (invitations), stockage. Message clair
  `PLAN_LIMIT_REACHED`. Un module hors offre est fermé (`MODULE_DISABLED`), ses données restent intactes.
- **Sans abonnement : aucune limite, tous les modules** (D-85). C'est le cas d'IUP-Santé. Pour couper un client, on le
  **suspend** (motif obligatoire) ; la réactivation rend l'accès à l'identique.
- **Accès exceptionnel** (prévu au module 01) : demandé depuis la fiche d'un établissement (motif, durée de 30 min à
  8 h), en lecture seule, signalé par e-mail à la direction. La direction le voit et peut le révoquer dans
  Établissement › Accès exceptionnels.

## 2. Données

`subscription_plans`, `subscriptions`, `subscription_payments` (tables de plateforme), registre `modules` et
`institution_modules` (module 05), `exceptional_access_grants` (module 01). Fonction `educore_platform_audit`
(`SECURITY DEFINER`, lecture seule) pour le journal des lignes sans établissement, que la RLS cache au compte
applicatif.

## 3. Tests

- Intégration (`platform.integration.spec.ts`, 13 tests) : console fermée aux utilisateurs d'établissement (même le
  directeur), création avec invitation et nom en double refusé, statistiques sans données personnelles, offre
  (code en double, prix décimal refusé), module hors offre fermé, limite de campus, module à la carte, paiement
  d'abonnement annulé avec motif, retour à l'accès complet sans abonnement, **scénario 8** (Bibliothèque désactivée
  puis réactivée : autres modules utilisables, ressources intactes), dépendances, suspension et réactivation,
  journal de sécurité, **accès exceptionnel** (aucune lecture sans lui ; lecture seule ; signalé et révocable).
- Non couvert : e2e Playwright de la console.

## 4. Reste à faire

- Valider D-85 (établissement sans abonnement = sans limite).
- e2e de la console ; vérification à l'écran sur le serveur.
- Facturation automatique des abonnements (relances, factures PDF) si EDUCORE est vendu à d'autres établissements.

# Prompt 19 — Super Admin SaaS : établissements, abonnements, modules

Référence : PRD §3.1, §6.4, §6.5. **Scénario d'acceptation 8.**

## À construire
1. **Console Super Admin** (`/admin-plateforme`, accessible au seul rôle Super Admin, MFA obligatoire) : création d'un établissement avec son premier directeur invité, activation et désactivation, suspension.
2. **Registre des modules** complet (`modules`, `module_dependencies`, `institution_modules`) : identifiant, nom, description, version, statut (disponible, activé, désactivé, maintenance), dépendances (impossible d'activer Délibérations sans Notes, ni de désactiver Notes si Délibérations est actif). Activation par établissement. **La désactivation ne supprime jamais de données** et la réactivation les retrouve intactes.
3. **Offres** (`subscription_plans`) Starter, Pro et Enterprise, administrables : modules inclus, limites (nombre d'étudiants, de campus, d'utilisateurs, de stockage). Modules à la carte. `subscriptions` (période, statut), `subscription_payments`. Les limites sont appliquées côté serveur avec des messages clairs.
4. **Statistiques globales** sans contenu confidentiel : nombre d'établissements, volumes agrégés, santé technique.
5. **Accès exceptionnel** (prévu au module 01) : interface de demande, durée limitée, motif, journal visible par le directeur de l'établissement concerné.
6. Journaux techniques et de sécurité consultables.

## Tests
Scénario 8 (désactiver Bibliothèque : les autres modules fonctionnent, les données sont conservées, la réactivation les retrouve), dépendances de modules, limites d'offre, le Super Admin ne lit pas les données d'un établissement sans accès exceptionnel.

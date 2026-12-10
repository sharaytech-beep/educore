---
description: Revue critique d'un module avant de le déclarer terminé (ex. /verifier 15)
argument-hint: <numéro du module>
---

Fais une revue critique et indépendante du module **$ARGUMENTS**, comme un relecteur senior qui n'a pas écrit le code. Ne corrige rien pendant la revue : liste d'abord.

Vérifie en particulier :
1. **Isolation multi-tenant** : chaque requête est-elle filtrée ? Existe-t-il un test A/B ? La RLS est-elle active sur les nouvelles tables ?
2. **Permissions** : chaque route a-t-elle `@RequirePermission` ? Les policies de portée (enseignant → ses classes, parent → ses enfants) sont-elles appliquées ?
3. **Fonctionnalités factices** : bouton sans action, donnée codée en dur, `TODO` qui simule un succès, mock laissé hors des tests.
4. **Argent et notes** : `Float` interdit, transactions, verrouillages, historisation, aucune suppression.
5. **Audit** des opérations sensibles.
6. **Cas limites** et messages d'erreur en français.
7. **Couverture de tests** des règles métier.
8. **Documentation** à jour.

Rends une liste classée par gravité (bloquant / important / mineur), avec le fichier et la ligne. Puis propose de corriger les points bloquants.

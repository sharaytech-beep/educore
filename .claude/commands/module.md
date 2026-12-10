---
description: Démarre ou reprend un module EDUCORE (ex. /module 07)
argument-hint: <numéro du module, ex. 07>
---

Nous travaillons sur le module **$ARGUMENTS** d'EDUCORE.

1. Relis `CLAUDE.md` et `PROJECT_STATUS.md`.
2. Ouvre le prompt correspondant dans `docs/prompts/` (le fichier qui commence par `$ARGUMENTS`) et la section du `docs/PRD.md` qu'il cite.
3. Vérifie que les modules dont il dépend sont terminés (✅ dans `PROJECT_STATUS.md`). Sinon, arrête-toi et dis-moi ce qui manque.
4. **Avant de coder**, présente-moi un plan court : tables et migrations, endpoints, permissions, écrans, événements émis et consommés, tests prévus, et les questions sur les points ambigus du PRD. Attends ma validation.
5. Après validation, développe par petites étapes : schéma → service + tests → controller + tests d'intégration → écrans → e2e. Lance les tests à chaque étape et fais un commit par étape cohérente.
6. Termine en vérifiant la « Définition de terminé » de `CLAUDE.md` point par point, puis mets à jour `PROJECT_STATUS.md`, `CHANGELOG.md`, `PERMISSIONS.md` et `docs/modules/`.

# PROJECT_STATUS — EDUCORE

> À mettre à jour par Claude Code à chaque étape importante. C'est le point de reprise de chaque nouvelle session.

**Dernière mise à jour :** 10 décembre 2026
**Module en cours :** 00 — Initialisation : partie A (analyse) faite, **en attente de validation** avant la partie B
**Prochain prompt à lancer :** `docs/prompts/00-initialisation.md`, partie B, après validation

## Avancement des modules

| # | Module | Statut | Tests | Notes |
|---|---|---|---|---|
| 00 | Initialisation du monorepo + infrastructure | 🟡 Partie A faite | — | Analyse livrée : ARCHITECTURE, DECISIONS, DATABASE, PERMISSIONS, ROADMAP |
| 01 | Socle : authentification, tenants, permissions, audit | ⬜ | — | |
| 02 | Établissement, campus, départements, années académiques | ⬜ | — | |
| 03 | Utilisateurs et rôles (UI d'administration) | ⬜ | — | |
| 04 | Structure académique : diplômes, filières, niveaux, classes, matières | ⬜ | — | |
| 05 | Layout, navigation dynamique, tableau de bord v1 | ⬜ | — | |
| 06 | Admissions et candidatures | ⬜ | — | |
| 07 | Étudiants et inscriptions | ⬜ | — | |
| 08 | Moteur de documents, cartes étudiantes, vérification QR | ⬜ | — | |
| 09 | Enseignants et affectations | ⬜ | — | |
| 10 | Emplois du temps | ⬜ | — | |
| 11 | Présences et absences | ⬜ | — | |
| 12 | Évaluations et notes | ⬜ | — | |
| 13 | Délibérations, bulletins, relevés | ⬜ | — | |
| 14 | Finances : frais, facturation, remises | ⬜ | — | |
| 15 | Finances : paiements, échéanciers, impayés, caisse, reçus | ⬜ | — | |
| 16 | Communication et notifications | ⬜ | — | |
| 17 | Portails étudiant, enseignant, parent | ⬜ | — | |
| 18 | Reporting et statistiques | ⬜ | — | |
| 19 | Super Admin SaaS : abonnements, registre des modules | ⬜ | — | |
| 20 | Extension santé : stages hospitaliers, carnet de compétences | ⬜ | — | |
| 21 | Stages et entreprises | ⬜ | — | |
| 22 | Bibliothèque | ⬜ | — | |
| 23 | RH, infrastructures, alumni | ⬜ | — | |

Légende : ⬜ non commencé · 🟡 en cours · ✅ terminé (selon la « Définition de terminé » de CLAUDE.md)

## Scénarios d'acceptation (PRD §15)

| # | Scénario | Statut |
|---|---|---|
| 1 | Admission → conversion en étudiant sans ressaisie | ⬜ |
| 2 | Inscription → matricule + dossier | ⬜ |
| 3 | Facture 500 000 / payé 200 000 / solde 300 000 + reçu | ⬜ |
| 4 | Appel → absences dans le dossier | ⬜ |
| 5 | Notes → moyennes configurées → publication | ⬜ |
| 6 | Bulletin PDF depuis le portail étudiant | ⬜ |
| 7 | Isolation entre deux établissements | ⬜ |
| 8 | Désactivation de la Bibliothèque sans perte de données | ⬜ |

## Bugs connus
—

## Décisions en attente

### Décisions d'architecture proposées (voir `docs/architecture/DECISIONS.md`)
- **D-09** Événements métier via une outbox transactionnelle (`domain_events`) + BullMQ.
- **D-11** Génération des PDF (Chromium) dans un worker séparé de l'API.
- **D-13** Déploiement sur le cluster Kubernetes de l'équipe (même schéma que Sharay Transit et Espoir).

### Questions ouvertes (à poser au client ou à trancher)
1. **Nom et marque** : proposition = produit « EDUCORE », IUP-Santé étant le premier établissement (son nom et son logo sur ses écrans et documents). À confirmer.
2. **Livrable immédiat** : documents d'analyse seuls, ou aussi une première version en ligne (connexion + `/health`) ?
3. **Hébergement** : serveur de l'équipe (`*.sharay.tech`) ou serveur du client ? Quel domaine ? Pays d'hébergement (exigence éventuelle de la CDP sur la localisation des données) ?
4. **Règlement des études d'IUP-Santé** : système LMD ? notes sur 20 ? compensation (entre matières, entre UE) ? seuils de validation et de rattrapage ? Indispensable pour le module 04.
5. **Formats de numérotation** : matricule, facture, reçu (ex. `IUPS-2027-00001`).
6. **Paiements mobiles** : comptes marchands Wave et Orange Money disponibles ? Lequel en premier ?
7. **SMS / WhatsApp** : fournisseur choisi ? Expéditeur des e-mails (domaine, boîte SMTP) ?
8. **Parents d'étudiants majeurs** : accès par défaut ouvert ou fermé ?
9. **Multi-campus** : IUP-Santé a-t-il plusieurs campus ?
10. **Extension santé** : liste des hôpitaux et services partenaires, référentiel de compétences par filière ; priorité par rapport aux autres modules ?
11. **Langue** : français uniquement, ou anglais prévu ?
12. **Projet test** mentionné par le client : à récupérer pour le comparer avec ce plan.

### Risques techniques
| # | Risque | Impact | Parade |
|---|---|---|---|
| R-01 | RLS + Prisma : Prisma ne gère pas les variables de session ; surcoût d'une transaction par requête | Fuite de données si mal fait ; performance | Extension Prisma + `set_config(…, true)` ; tests « SQL brut sans contexte bloqué » ; mesure de la performance au module 01 |
| R-02 | PostgreSQL partagé sur le serveur : il faut créer **deux rôles** (owner et app sans `BYPASSRLS`) | La RLS ne protège rien si l'application est propriétaire des tables | Script de création de base adapté (modèle `creer-base.sh` de Sharay Espoir), vérifié à la mise en ligne |
| R-03 | Image API alourdie par Chromium (≈ 400 Mo, mémoire) | Démarrages lents, OOM | Worker séparé (D-11), limites mémoire, file `pdf` |
| R-04 | Nouveaux services à état sur le cluster (Redis, MinIO) | Perte de fichiers si le volume est supprimé | Volume `local-path` en `Retain`, sauvegarde quotidienne bucket + `pg_dump`, procédure de restauration testée |
| R-05 | Moteur de notes (LMD, compensation, capitalisation) complexe et propre à chaque établissement | Résultats officiels faux | Règles en base, moteur pur testé exhaustivement, simulateur validé par la direction des études (module 04) |
| R-06 | Concurrence sur la numérotation et les paiements | Doublons, sur-affectation | `UPDATE … RETURNING` et `SELECT … FOR UPDATE` en transaction ; tests de 100 appels parallèles |
| R-07 | API mobile money (Wave, Orange Money) : contrats, sandbox, webhooks publics | Retard du module 15 | Adaptateurs derrière une interface ; adaptateur désactivé sans clés (jamais de paiement simulé) |
| R-08 | Monorepo pnpm alors que les autres projets de l'équipe sont en npm | Dockerfiles et CI à adapter | `corepack` + `turbo prune --docker` + `pnpm fetch` |
| R-09 | Périmètre très large (24 modules) face aux échéances | Livraisons partielles | Jalons J0 → J6 (`ROADMAP.md`) ; chaque jalon est démontrable sur données réelles |
| R-10 | Performance avec des milliers d'étudiants (PRD §13) | Lenteur du tableau de bord | Index `institution_id` en tête, `pg_trgm`, pagination serveur, caches d'indicateurs, seed de charge au module 18 |
| R-11 | Fuseau horaire : serveurs en UTC, établissement en `Africa/Dakar` | Dates décalées (échéances, séances) | `timestamptz` en base, conversion à l'affichage, `date` pour les dates civiles, tests dédiés |
| R-12 | Conformité (loi 2008-12, CDP) | Juridique | Minimisation, export et rectification, conservation paramétrable ; déclaration CDP à la charge du client |

## Prochaines tâches
1. **Valider la partie A** (documents d'analyse et décisions proposées D-09, D-11, D-13).
2. Partie B du module 00 : monorepo, `apps/web`, `apps/api` (`/api/v1/health`), packages, outils, CI.
3. Obtenir les réponses aux questions ouvertes 1 à 4 avant le module 04.

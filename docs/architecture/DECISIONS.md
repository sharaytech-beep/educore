# Décisions d'architecture (ADR)

> Chaque décision a un numéro, un statut et une justification. Pour en changer une, on ajoute une nouvelle entrée qui la remplace, sans effacer l'ancienne.
> Statuts : **Acceptée** · **Proposée** (à valider) · **Remplacée par D-xx**.

| #    | Décision                                                                                                     | Statut                |
| ---- | ------------------------------------------------------------------------------------------------------------ | --------------------- |
| D-01 | Monolithe modulaire, pas de microservices                                                                    | Acceptée              |
| D-02 | Monorepo pnpm + Turborepo, modules métier dans `apps/api/src/modules`                                        | Acceptée              |
| D-03 | Next.js (App Router) + React + TypeScript strict + Tailwind + shadcn/ui                                      | Acceptée              |
| D-04 | NestJS pour l'API REST `/api/v1`                                                                             | Acceptée              |
| D-05 | PostgreSQL 16 + Prisma, migrations versionnées                                                               | Acceptée              |
| D-06 | Isolation : `institution_id` + extension Prisma + RLS, deux comptes PostgreSQL                               | Acceptée              |
| D-07 | Sessions en base + cookie httpOnly (pas de JWT), argon2id, MFA TOTP                                          | Acceptée (MFA : D-84) |
| D-08 | Zod partagé front/back                                                                                       | Acceptée              |
| D-09 | Événements métier via une outbox transactionnelle + BullMQ                                                   | Acceptée              |
| D-10 | Stockage des fichiers sur disque (volume), derrière un service unique ; ~~S3~~                               | Modifiée (10/12/2026) |
| D-11 | PDF via Playwright/Chromium dans un **worker** séparé de l'API                                               | Acceptée              |
| D-12 | Tests : Vitest, Supertest + base de test, Playwright                                                         | Acceptée              |
| D-13 | Déploiement : Docker → Docker Hub → Kubernetes (Traefik, cert-manager), comme les autres projets de l'équipe | Acceptée (10/12/2026) |
| D-14 | Argent en `BigInt` FCFA, notes en `Decimal`                                                                  | Acceptée              |
| D-15 | Identifiants UUID générés en base                                                                            | Acceptée              |
| D-16 | Règles de calcul des notes en JSON versionné, validé par Zod, moteur pur                                     | Acceptée              |
| D-17 | Police Calibri (Carlito en repli), à la place d'Inter                                                        | Acceptée (10/12/2026) |
| D-24 | Distribution des événements par PostgreSQL (`SKIP LOCKED`) ; BullMQ réservé aux tâches lourdes               | Acceptée (12/12/2026) |
| D-25 | Comptes candidats : utilisateurs ordinaires sans appartenance à l'établissement                              | Acceptée (12/12/2026) |
| D-26 | Générateur de documents commun ; PDF courts rendus dans l'API (précise D-11)                                 | Acceptée (12/12/2026) |
| D-27 | Limitation de débit des routes publiques en mémoire, par route et par adresse IP                             | Acceptée (12/12/2026) |
| D-28 | Admission sans classe unique : inscription « classe à affecter » ; double cursus par inscription secondaire  | Acceptée (12/12/2026) |
| D-29 | Numérotation remise à zéro par année académique : {YY} = année de début de l'année académique                | Acceptée (12/12/2026) |

---

## D-01 — Monolithe modulaire

**Contexte.** Le PRD §6.2 demande explicitement un « Modular Monolith » pour la première version. L'équipe est réduite et le produit doit être livré par étapes.
**Décision.** Une API, un site web et une base, découpés en modules aux frontières vérifiées (règles de dépendance, test d'architecture en CI).
**Conséquences.** Déploiement et transactions simples (un paiement et son audit dans la même transaction). On pourra extraire un module plus tard si un besoin de charge réel apparaît.

## D-02 — Monorepo pnpm + Turborepo

**Décision.** Un dépôt unique : `apps/web`, `apps/api`, `packages/*`. pnpm pour l'espace disque et la rigueur des dépendances, Turborepo pour le cache des tâches.
**Écart assumé avec le PRD §16.3.** Le PRD propose un dossier `modules/` à la racine. Avec NestJS, un module métier _est_ un module Nest : on le place dans `apps/api/src/modules/<module>` (`CLAUDE.md` §4). Le PRD précise que sa structure est indicative.
**Conséquences.** Les autres projets de l'équipe utilisent les workspaces npm. Les Dockerfiles doivent donc utiliser `corepack` + `pnpm fetch` / `turbo prune` (voir D-13).

## D-03 — Frontend Next.js

**Décision.** Next.js App Router, React, TypeScript `strict`, Tailwind CSS, shadcn/ui (Radix, accessible), Recharts, TanStack Table et Query. Police Inter, palette de `CLAUDE.md` §8.
**Justification.** C'est la stack imposée par le PRD §6.1, maîtrisée par l'équipe (Sharay Espoir). La sortie `standalone` produit une image Docker légère.
**Règle.** Aucune logique métier côté web : les calculs sont faits par l'API.

## D-04 — Backend NestJS

**Décision.** NestJS (TypeScript) avec préfixe `/api/v1`, configuration validée par Zod au démarrage, filtre d'erreurs global au format `{ error: { code, message, details } }`, logger pino en JSON.
**Justification.** Modules, injection de dépendances et guards correspondent exactement au besoin : modules métier, guard central de permissions, contexte tenant. L'équipe l'utilise déjà (Transit, Espoir, Immo).

## D-05 — PostgreSQL 16 + Prisma

**Décision.** PostgreSQL 16, ORM Prisma, migrations versionnées. Le SQL spécifique (RLS, contraintes d'exclusion, index trigramme, `CHECK`) est placé dans des migrations SQL écrites à la main.
**Conséquences.** Prisma ne gère pas nativement les variables de session pour la RLS : on passe par une extension du client (voir D-06).

## D-06 — Isolation des établissements : trois verrous

**Décision.** (1) `institution_id` non nul et indexé sur toute table métier ; (2) une extension Prisma qui l'impose en lecture et en écriture et échoue sans contexte ; (3) la RLS PostgreSQL (`ENABLE` + `FORCE`) avec `current_setting('app.current_institution_id')`, posé par `set_config(…, true)` dans chaque transaction.
**Deux comptes PostgreSQL.** `educore_owner` (migrations) et `educore_app` (exécution, sans `BYPASSRLS`, non propriétaire des tables).
**Justification.** PRD §6.3 : séparation « au niveau des API et de la base ». Un seul verrou applicatif ne résiste pas à une requête brute oubliée.
**Conséquences.** Chaque opération tenant passe dans une transaction, avec un léger surcoût à mesurer au module 01. Sur le serveur partagé, il faut pouvoir créer deux rôles PostgreSQL (risque R-02).

## D-07 — Sessions en base plutôt que JWT

**Décision.** Un jeton opaque de 256 bits dans un cookie `httpOnly`, `Secure`, `SameSite=Lax`. Seul son hash SHA-256 est stocké dans `user_sessions`. Mots de passe hachés en argon2id. MFA TOTP obligatoire pour les rôles sensibles (Super Admin, Directeur général, Comptable), avec des codes de secours. Verrouillage progressif après des échecs répétés.
**Justification.** La révocation immédiate est exigée : désactivation d'un compte, changement de rôle, vol de session. Avec un JWT, il faudrait une liste noire, ce qui revient à une session en base. Le cookie `httpOnly` n'est pas lisible par du JavaScript injecté.
**Écart avec les autres projets.** Transit et Espoir utilisent JWT. EDUCORE manipule des notes et des paiements : la révocation prime.

## D-08 — Validation Zod partagée

**Décision.** Les schémas sont dans `packages/validation`, importés par le web (formulaires) et par l'API (pipe de validation). L'API valide toujours, même si le web a déjà validé.

## D-09 — Événements métier : outbox transactionnelle (Acceptée)

**Contexte.** Les modules communiquent par événements (PRD §6.2). Un émetteur en mémoire simple perd l'événement si le processus s'arrête après le `COMMIT`, ou l'émet alors que la transaction a échoué.
**Décision proposée.** Table `domain_events` écrite dans la transaction métier, publiée dans BullMQ par un dispatcher, avec des consommateurs idempotents.
**Alternative écartée.** `@nestjs/event-emitter` seul : simple mais non fiable (exemple : facture non créée après une inscription).

## D-10 — Stockage des fichiers (modifiée le 10/12/2026)

**Décision initiale** : API compatible S3 (MinIO en développement), URLs signées de courte durée.

**Décision actuelle** (validée le 10/12/2026, module 02) : comme Sharay Transit et Sharay Immo, les fichiers sont écrits **sur disque**,
derrière un service unique (`apps/api/src/core/storage`) :

- en ligne, un volume Kubernetes (`educore-storage-pvc`, `local-path`) monté sur `/app/storage` ; en local, un dossier (`FILES_STORAGE_DIR`) ;
- un sous-dossier par établissement, des noms aléatoires (`<uuid>.bin`), jamais le nom d'origine ;
- contenu réel vérifié (signature binaire du format) et taille limitée ; SVG refusé (risque de script) ;
- signatures et cachets **chiffrés** (AES-256-GCM, `FILES_ENCRYPTION_KEY`), comme les fichiers de Transit ;
- **aucune URL publique** : les fichiers sont servis par l'API après contrôle de l'établissement et de la permission.

**Pourquoi.** Même méthode que les autres projets de l'équipe, même code en local et en ligne (le stockage se teste sur le PC
sans MinIO ni Docker), contrôle d'accès à chaque téléchargement.
**Conséquences.** Une seule instance de l'API en ligne (le volume `local-path` n'est pas partagé entre nœuds) ; sauvegarde du
volume à prévoir avec celle de la base. Le passage à S3 reste possible en remplaçant l'implémentation du service, sans toucher
aux modules.

## D-11 — Génération PDF dans un worker (Acceptée)

**Décision proposée.** Rendu HTML → PDF via Playwright/Chromium, exécuté **uniquement** par le worker (même image, `APP_ROLE=worker`, déploiement séparé). L'API dépose la demande dans la file `pdf` ; un document unitaire urgent (un reçu) peut être attendu jusqu'à 10 s.
**Justification.** Chromium ajoute environ 400 Mo à l'image et consomme beaucoup de mémoire. Isolé dans le worker, un rendu lourd ne ralentit pas l'API.

## D-12 — Stratégie de tests

**Décision.**

- Vitest pour les tests unitaires des règles métier, en particulier `packages/shared` (argent, numérotation, moteur de notes).
- Vitest + Supertest sur une vraie base PostgreSQL de test (`postgres_test`, port 5433) pour les tests d'intégration, **RLS active**.
- Playwright pour les scénarios d'acceptation 1 à 8 (PRD §15).
- Pour chaque module : un test d'isolation multi-tenant et un test de permission refusée.

## D-13 — Déploiement Kubernetes (Acceptée le 10/12/2026 : même méthode que Sharay Transit, Immo et Espoir)

**Contexte.** L'équipe déploie déjà Sharay Transit, Sharay Espoir, Sharay Immo et DS Group selon le même schéma sur un cluster Kubernetes : Traefik, cert-manager, PostgreSQL du serveur, un namespace par projet.
**Décision proposée.** Le même schéma pour EDUCORE : GitHub Actions (lint, typecheck, test) → images Docker Hub `educore-api` et `educore-web` (tag = SHA du commit) → `kubectl set image` par SSH. Un namespace dédié contiendra les déploiements `api`, `web` et `worker`, plus Redis et MinIO (volume `local-path` passé en `Retain`).
**Conditions.** Le domaine, le serveur cible (celui de l'équipe ou celui du client) et la possibilité de créer deux rôles PostgreSQL sont à confirmer (voir `PROJECT_STATUS.md`).
**Indépendance.** Le Docker Compose et les manifestes restent standards : aucune dépendance à un hébergeur précis (PRD §6.1).

## D-14 — Montants et notes

**Décision.** Montants en `BigInt` (FCFA, sans décimales, PRD), sérialisés en chaîne dans le JSON et formatés `500 000 FCFA` à l'affichage. Notes en `Decimal(7,3)`, avec barème et coefficients en `Decimal`. `Float` est interdit pour ces deux usages, et un lint sur le schéma Prisma le vérifie.

## D-15 — Identifiants

**Décision.** UUID générés en base (`gen_random_uuid()`). Les numéros lisibles (matricules, factures, reçus, documents) viennent du service de numérotation, configurable par établissement. Ils ne servent jamais de clé primaire.

## D-16 — Règles de calcul des notes

**Décision.** `grading_rules` : un document JSON par diplôme, formation et année, avec un champ `version`, validé par un schéma Zod. Le moteur est un ensemble de **fonctions pures** dans `packages/shared/grading`, testées de façon exhaustive (LMD avec et sans compensation, système classique à coefficients). Chaque résultat enregistre la version de la règle utilisée.
**Justification.** PRD §8.4 : « ne jamais coder définitivement les règles de calcul ».

## D-17 — Police de l'interface (Acceptée le 10/12/2026)

**Décision.** Police de la charte du client : **Calibri**. Calibri appartient à Microsoft et ne peut pas être servie
comme police web : l'interface l'utilise quand elle est installée sur le poste (Windows, Office), sinon **Carlito**,
police libre aux mêmes dimensions, servie par `next/font` (aucune requête vers Google pour l'utilisateur). Remplace Inter
(PRD §9.1 : « Inter ou équivalent »).
**Conséquence.** Même rendu et même mise en page sur tous les postes ; aucune licence de police à acheter.

## D-19 — Registre des modules et composants d'interface (Acceptée le 11/12/2026)

**Décision.** Le registre des 20 modules métier du PRD (et de l'extension santé) est écrit dans
`packages/shared/src/modules.ts` et recopié dans la table `modules` au démarrage de l'API. Un module regroupe les
permissions de même préfixe (`finance.*`). Les fonctions transverses (établissement, utilisateurs, rôles, audit, tableau
de bord) ne sont pas des modules : toujours actives. **Un module est activé tant que l'établissement ne l'a pas
désactivé** (pas de ligne dans `institution_modules` = activé) : la création d'un établissement n'a rien à initialiser
et aucun écran ne disparaît par oubli. Un module désactivé ou en maintenance perd ses permissions (menus et boutons
disparaissent) et ses routes répondent `403 MODULE_DISABLED` ; ses données restent intactes.
Les composants d'interface (`DataTable`, `KpiCard`, `FormStepper`…) restent dans `apps/web/src/components/ui` tant
qu'il n'existe qu'une application web ; ils passeront dans `packages/ui` si une deuxième application en a besoin.
La recherche globale et les indicateurs du tableau de bord passent par un registre (`core/workspace`) que chaque module
remplit : le socle n'importe aucun module.
**Conséquence.** L'offre commerciale (module 19) pourra restreindre les modules activables sans changer ce mécanisme.

## D-18 — Couleurs propres à chaque établissement (Acceptée le 10/12/2026)

**Décision.** Chaque établissement peut régler sa **couleur principale** et sa **couleur d'accent** (`#rrggbb`, champs
`brand_primary_color` et `brand_accent_color` d'`institutions`). Une fois connecté, l'interface prend ces couleurs :
boutons, liens et onglets (principale), barre latérale et titres (principale très foncée, calculée), repère du menu et
liserés (accent). Sans réglage, la palette EDUCORE de CLAUDE.md §8 s'applique. Les pages de connexion, où aucun
établissement n'est encore choisi, restent aux couleurs EDUCORE.
**Conséquence.** IUP-Santé a les couleurs de son logo (violet `#670CD7`, vert `#0ABA00`) sans figer l'application pour les
autres établissements. Les couleurs d'état (vert succès, orange alerte, rouge erreur) ne changent jamais.

## D-20 — Modèle de la structure académique (Acceptée le 11/12/2026, module 04)

**Décision.** Diplôme → formation → niveaux et spécialités sont **permanents** (ils ne dépendent pas de l'année). Le
diplôme porte le système (LMD, classique, modulaire) et le découpage de chaque niveau (`period_kind` ×
`periods_per_level`, ex. 2 semestres). Ce qui change d'une année à l'autre est rangé dans une **maquette** (`curricula`)
par formation, spécialité éventuelle et année : UE, matières, coefficients, crédits et volumes horaires. Les classes
appartiennent à une année. Le PRD (§7) prévoyait `program_subjects` et `course_components` : remplacés par
`teaching_units` + `curriculum_subjects` (heures CM/TD/TP/autres en colonnes), plus simples à interroger et à figer.
**Conséquence.** La liste des formations reste stable pour les inscriptions et les statistiques pluriannuelles ; la
maquette d'une année se prépare par duplication de la précédente.

## D-21 — Maquettes figées par année (Acceptée le 11/12/2026, module 04)

**Décision.** Une matière ajoutée à une maquette **copie** les valeurs du catalogue (code, intitulé, coefficient,
crédits, heures) ; modifier le catalogue ne change aucune maquette. Dupliquer une maquette copie tout dans une
transaction (`copied_from_id` garde l'origine). La maquette d'une année clôturée est en lecture seule
(`409 ACADEMIC_YEAR_CLOSED`).
**Conséquence.** Les notes, bulletins et relevés des années passées restent calculés sur les coefficients et crédits
de leur année (PRD §8.4).

## D-22 — Numérotation des périodes (Acceptée le 11/12/2026, module 04)

**Décision.** Une UE est placée par `period_index` (1 … `periods_per_level`) **dans son niveau** ; le libellé est
calculé (`periodLabel`) : les semestres se numérotent sur tout le cursus (L1 → S1-S2, L2 → S3-S4), les trimestres et modules dans le niveau,
« Année » pour un découpage annuel. Les périodes calendaires de l'année (`academic_periods`, module 02) restent distinctes : elles
datent les semestres, la maquette les numérote.
**Conséquence.** Réduire le découpage d'un diplôme déjà utilisé est refusé (`409 PERIODS_IN_USE`).

## D-23 — Règles de calcul versionnées et moteur exact (Acceptée le 11/12/2026, module 04 ; précise D-16)

**Décision.**

- Une règle (`grading_rules`) a une portée : établissement, diplôme ou formation, avec ou sans année. Chaque
  modification **crée une version** ; la précédente est close (`superseded_at`) et conservée. Des triggers PostgreSQL
  interdisent toute autre modification et toute suppression, même en SQL direct.
- Résolution : la règle en vigueur la plus précise l'emporte (formation + année, formation, diplôme + année, diplôme,
  établissement + année, établissement). Retirer une règle fait s'appliquer la plus générale.
- Le moteur (`packages/shared/src/grading`) est fait de fonctions pures sur des **rationnels exacts** (BigInt) :
  aucun arrondi flottant ; l'arrondi paramétré (au plus proche, troncature, aucun) n'est appliqué qu'aux moyennes
  affichées. Il couvre LMD (compensation matière/UE/semestre/année, plancher, note éliminatoire, capitalisation, passage
  avec dettes) et classique (coefficients), le rattrapage (meilleure note, remplacement, plafond) et explique chaque
  étape en français.
- Trois modèles de départ (LMD avec compensation, LMD sans compensation, classique) sont proposés à la création ; ce
  ne sont que des modèles : le calcul lit toujours la règle enregistrée.
- Un simulateur (`POST /grading-rules/simulate`) calcule sur la structure d'une maquette et des notes fictives, sans
  rien enregistrer, pour que la direction des études valide la règle (risque R-05).
  **Conséquence.** Le module 12 enregistrera, avec chaque résultat, l'identifiant de la version de règle utilisée.

## D-24 — Distribution des événements métier par PostgreSQL (Acceptée le 12/12/2026, module 06 ; précise D-09)

**Contexte.** D-09 prévoyait une outbox publiée dans BullMQ. Redis n'est pas encore installé sur tous les postes et
l'outbox suffit à elle seule à garantir la livraison.
**Décision.** L'événement est écrit dans `domain_events` **dans la transaction métier** (`DomainEventsService.publish`).
Un distributeur intégré à l'API réserve les événements en attente avec `FOR UPDATE SKIP LOCKED` (fonction
`educore_claim_domain_events`, plusieurs instances possibles), puis appelle chaque abonné dans une transaction de
l'établissement de l'événement. `domain_event_deliveries` (unique `event_id, consumer`) garantit qu'un abonné ne traite
jamais deux fois un événement ; un échec est retenté avec un délai croissant (10 tentatives). Les tables sont en ajout seul.
**Conséquence.** Pas de dépendance à Redis pour les événements ; BullMQ reste prévu pour les tâches lourdes (e-mails
en masse, PDF par lots, relances). Les tests appellent `drain()` (`EVENTS_POLL_MS=0`).

## D-25 — Comptes candidats (Acceptée le 12/12/2026, module 06)

**Décision.** Un candidat crée un compte EDUCORE ordinaire (`users`) depuis `/candidater/<établissement>`, sans
appartenance ni rôle : il n'a accès à aucun écran du back-office. Les routes `/public/admissions/:slug/…` déterminent
l'établissement par l'adresse et ne servent au candidat que ses propres dossiers (un autre dossier répond 404). Le dépôt
exige une adresse e-mail confirmée. La création de compte répond pareil que l'adresse existe ou non, et un champ piège
écarte les robots.
**Conséquence.** À la conversion, le module 07 rattache ce même compte à l'étudiant (portail étudiant, module 17).

## D-26 — Générateur de documents commun (Acceptée le 12/12/2026, module 06 ; précise D-11)

**Décision.** `DocumentsService` (module `documents`) produit les PDF à partir de modèles déclarés par les modules
(clé, titre, corps HTML échappé), avec l'en-tête de l'établissement (logo, coordonnées, couleur), le signataire
principal et sa signature, en Calibri/Carlito. Rendu par Chromium (playwright-core), JavaScript désactivé et sans accès
réseau. Les lettres courtes (une page) sont rendues dans l'API ; les lots (bulletins, cartes en masse) passeront par un
worker BullMQ comme prévu par D-11. Le module 08 ajoute les modèles en base, la numérotation, l'empreinte et le QR de
vérification sans changer les appelants.

## D-27 — Limitation de débit des routes publiques (Acceptée le 12/12/2026, module 06)

**Décision.** `@RateLimit(n, secondes)` sur les routes exposées sans compte (création de compte candidat, démarrage
de dossier, envoi de pièces), compté par route et par adresse IP dans une fenêtre fixe, en mémoire. Au-delà : `429
TOO_MANY_REQUESTS`. `RATE_LIMIT_FACTOR` multiplie les limites (tests).
**Conséquence.** Avec plusieurs instances de l'API, la limite s'applique par instance ; un compteur Redis la rendra
globale quand Redis sera en place partout.

## D-28 — Inscription après admission et double cursus (Acceptée le 12/12/2026, module 07)

**Contexte.** Une candidature acceptée indique une formation et un niveau, pas une classe. Le PRD demande aussi une
seule inscription active par étudiant et par année, tout en citant les doubles cursus.
**Décision.** L'abonné de `admission.accepted` affecte l'étudiant d'office s'il n'existe qu'une classe ouverte, avec de
la place, pour cette formation et ce niveau ; sinon l'inscription est créée « classe à affecter » (`class_id` nul) et la
scolarité choisit la classe depuis la fiche. La règle « une inscription active par année » vise l'inscription
**principale** (index unique partiel `WHERE NOT is_secondary`) ; un double cursus est une inscription secondaire, possible
seulement en plus d'une principale, et jamais deux fois la même formation la même année. Les transferts et changements
de filière sont des types d'inscription qui closent et lient l'inscription précédente (`previous_id`) : la table
`student_transfers` prévue dans `DATABASE.md` n'est pas créée.
**Conséquence.** Les listes affichent « À affecter » ; les effectifs par classe (emplois du temps, notes) ignorent ces
inscriptions tant qu'elles ne sont pas affectées.

## D-29 — Numérotation par année académique (Acceptée le 12/12/2026, module 07 ; précise le module 02)

**Contexte.** Le matricule par défaut `{PREFIX}{YY}{SEQ:5}` repart à zéro à chaque année académique, mais `{YY}` était
l'année civile du jour : deux années académiques commencées la même année civile (ou un dossier créé en décembre pour
l'année suivante) produisaient les mêmes numéros. Les tests l'ont montré (violation d'unicité).
**Décision.** Quand une séquence est remise à zéro par année académique, `{YY}`/`{YYYY}` désignent l'année de **début**
de l'année académique concernée (2026-2027 → 26). Un dossier créé sans inscription prend l'année de travail ; sans
aucune année académique, la création est refusée (`409 NO_ACADEMIC_YEAR`).
**Conséquence.** Les numéros restent uniques et lisibles (« ETU26… » = promotion 2026-2027). Les séquences remises à zéro
par année civile ne changent pas.

## D-30 — Modèles de documents personnalisables (Proposée le 11/12/2026, module 08 — à valider)

**Contexte.** Le prompt 08 demande des modèles HTML/CSS à variables, fournis par défaut et personnalisables par
l'établissement, avec aperçu. Les lettres du module 06 sont produites par du code (conditions, listes).
**Décision.** Le texte par défaut d'un modèle reste dans le code du module qui le déclare ; une personnalisation est une
ligne `document_templates` (une par modèle et par établissement, `version` incrémentée à chaque enregistrement) qui le
remplace. Retirer la personnalisation rétablit le défaut. Langage volontairement minimal : `{{variable}}` (toujours
échappée) et `{{#if variable}} … {{else}} … {{/if}}`. Les variables autorisées sont déclarées par le modèle ; une
variable inconnue, un bloc non fermé, un `<script>` ou un CSS qui charge une ressource externe sont refusés
(`400 TEMPLATE_INVALID`). L'en-tête, le logo, la signature, le pied de page et le QR sont ajoutés par le moteur, hors du
texte personnalisable. Sont personnalisables : certificat de scolarité, attestation d'inscription, carte d'étudiant.
Les lettres d'admission restent produites par le code (personnalisables plus tard si besoin).
**Conséquence.** Un établissement ne peut pas casser la mise en page officielle ni injecter de script ; le rendu se fait
de toute façon dans Chromium sans JavaScript ni réseau. Chaque document émis garde la version du modèle utilisée.

## D-31 — Vérification publique des documents (Proposée le 11/12/2026, module 08 — à valider)

**Contexte.** Chaque document officiel porte un QR vers `/verifier/<code>` ; la page ne doit rien révéler de
confidentiel et le code ne doit pas être devinable.
**Décision.** Code de 20 caractères tirés au hasard (`crypto.randomInt`) dans un alphabet de 31 signes sans
ambiguïté (sans 0/O, 1/I/L) : environ 99 bits. Il est stocké dans `generated_documents.verification_code` (unique) : la
table `document_verifications` prévue dans `DATABASE.md` n'est pas créée. La page publique trouve l'établissement par la
fonction `educore_document_institution(code)` (SECURITY DEFINER, ne renvoie que l'identifiant), puis lit le document
dans le contexte de cet établissement (RLS). Elle n'affiche que : type, numéro, établissement, date d'émission, date de
validité, état (valide, expiré, révoqué, avec la date de révocation) et le nom masqué (« A****** N***** »). Le motif de
révocation n'est jamais public. Code inconnu ou mal formé : même réponse `404`. Débit limité à 30 vérifications par
minute et par adresse IP.
**Conséquence.** Énumérer les codes est impraticable ; une personne qui scanne le QR peut confirmer l'authenticité en
comparant le nom masqué au document présenté.

## D-32 — Génération des lots de cartes sans file d'attente, pour l'instant (Proposée le 11/12/2026, module 08 — à valider)

**Contexte.** CLAUDE.md prévoit BullMQ + Redis pour les PDF lourds. Redis n'est pas encore déployé (il manque sur le
poste de développement et n'est pas branché au serveur) ; une file sans Redis bloquerait la fonction.
**Décision.** Les cartes d'une classe sont émises dans la requête (une carte numérotée et vérifiable par étudiant actif,
puis une planche A4 de 10 cartes par page), avec un plafond de 200 cartes par lot (`400 BATCH_TOO_LARGE` au-delà). Une classe de 40 étudiants prend une dizaine de secondes.
**Conséquence.** Quand Redis sera en place (au plus tard au module 16, notifications), la même méthode sera appelée par
un travailleur BullMQ et l'écran recevra le PDF à la fin du traitement.

## D-33 — Découpage du module 08 et documents officiels du module 06 (Proposée le 11/12/2026, module 08 — à valider)

**Contexte.** Le moteur de documents est utilisé par les modules 06 et 07, et les certificats ou cartes ont besoin des
données du module 07 : un seul module créerait une dépendance circulaire (interdite par CLAUDE.md §4).
**Décision.** Deux modules Nest :

- `documents` : moteur (rendu, modèles, émission numérotée, registre, vérification publique), sans dépendance métier ;
- `student-documents` : certificats, attestations, cartes, demandes, et consultation du registre limitée à la portée des
  dossiers étudiants (un utilisateur à portée restreinte ne voit que les documents de ses étudiants ; les documents sans
  étudiant, comme les lettres de décision, restent réservés aux portées complètes).

Les lettres d'admission et de refus du module 06 deviennent des documents officiels (numéro, empreinte, QR) ; l'accusé
de réception, la convocation et la liste des admis restent de simples PDF non enregistrés.
**Conséquence.** Aucun cycle entre modules ; chaque nouveau module qui délivre un document officiel (relevés,
attestations de réussite, reçus) appelle `DocumentsService.issue`.

## D-34 — Profils enseignants, policy et fin d'affectation (Proposée le 11/12/2026, module 09 — à valider)

**Contexte.** Le prompt 09 lie l'enseignant à un utilisateur ; certains vacataires n'ont pas (encore) de compte. La
règle 11 du PRD limite l'enseignant à ses classes et matières.
**Décision.**

- Un profil enseignant peut exister sans compte ; le lien vers un compte (membre actif de l'établissement) est
  facultatif et unique. Le rôle « Enseignant » reste attribué explicitement dans Utilisateurs : lier un profil ne donne
  aucun droit à lui seul.
- Droit « policy » d'un enseignant : son propre profil, ses affectations, ses heures et ses vacations ; le reste répond
  `404`. `TeachersAccess.teacherCanAccess(classId, subjectId?)` et `assignedClassIds()` sont le contrat public réutilisé
  par les présences, les notes et le portail ; la portée de lecture des dossiers étudiants (module 07) l'utilise déjà.
- Une affectation n'est jamais supprimée : on la termine (`ended_at`), ce qui retire l'accès à la classe et conserve
  les heures et l'historique. Une seule affectation en cours par enseignant × classe × matière × type.
  **Conséquence.** Les modules 11, 12 et 17 n'ont qu'un appel à faire pour respecter la règle 11.

## D-35 — Calcul et paiement des vacations (Proposée le 11/12/2026, module 09 — à valider)

**Contexte.** Le prompt demande « taux × heures validées », une validation par la direction des études et un état de
paiement relié plus tard à la finance. Les permanents ont un service dû ; seules leurs heures au-delà sont payées.
**Décision.**

- Contrat : type (CDI, CDD, vacation), dates (sans chevauchement, garanti par PostgreSQL), taux horaire en FCFA entiers,
  service annuel dû (heures) pour CDI/CDD.
- État de vacation (`VAC-2026-00001`, numérotation paramétrable) : heures validées, non encore payées, de la période ;
  contrat en vigueur à la date de chaque heure ; pour CDI/CDD, les premières heures validées de l'année académique
  couvrent le service et ne sont pas payées ; montant par contrat = arrondi(taux × minutes / 60), au franc près.
  Heures sans contrat ou sans taux : signalées, non payées.
- L'état est créé « validé » par la direction des études (`teachers.hours.validate`) ; le paiement est constaté par la
  comptabilité ou la direction (`teachers.contract.manage`, en attendant le module 14) avec une référence obligatoire ;
  l'annulation exige un motif et libère les heures. Ni suppression ni modification du montant (garanti par la base).
- Événements `teachers.vacation.validated`, `.paid`, `.cancelled` pour la finance (module 14).
  **Conséquence.** Si IUP-Santé paie différemment (forfait, taux par type CM/TD/TP), il faudra un taux par type
  d'enseignement dans le contrat ; le calcul est isolé dans `vacation-calculator.ts`.

## D-36 — Heures déclarées avant les emplois du temps (Proposée le 11/12/2026, module 09 — à valider)

**Contexte.** Les heures faites viendront des séances de l'emploi du temps (module 10), pas encore développé.
**Décision.** L'enseignant déclare ses heures sur ses affectations (la direction des études peut déclarer pour tout
enseignant) : date passée ou du jour, durée de 15 min à 12 h, en minutes entières. Elles restent « à valider » jusqu'à
la décision de la direction des études (validation ou rejet motivé, en lot). Une heure validée ou rejetée est
verrouillée et jamais supprimée (déclencheur PostgreSQL). Les séances faites du module 10 créeront les mêmes lignes
(`source = schedule`, une fois par séance) via `AssignmentsService.recordSessionHours`.
**Conséquence.** Le bilan (prévu, fait, restant, complémentaire) fonctionne dès maintenant.

## D-37 — Disponibilités en deux tables (Proposée le 11/12/2026, module 09 — à valider)

**Contexte.** DATABASE.md prévoyait une table `teacher_availability` pour les disponibilités et indisponibilités.
**Décision.** Deux tables : `teacher_availability` (créneaux hebdomadaires, jour 1–7, minutes depuis minuit en heure de
Dakar, remplacés en bloc, sans chevauchement le même jour) et `teacher_unavailabilities` (périodes ponctuelles en
horodatage, motif facultatif). Le module 10 lira les deux pour ses contrôles de conflit.
**Conséquence.** Requêtes de conflit simples ; une indisponibilité retirée est conservée (suppression logique).

## D-38 — Récurrence matérialisée en séances (Proposée le 11/12/2026, module 10 — à valider)

**Contexte.** Le PRD demande une récurrence hebdomadaire avec des exceptions, et le contrôle des conflits côté serveur.
**Décision.** Une série (`schedule_series`) décrit la règle : jour 1–7, heures murales dans le fuseau de
l'établissement, une semaine sur 1 à 4, dates de début et de fin dans la période de l'emploi du temps. À
l'enregistrement, toutes ses séances (`schedule_sessions`) sont créées d'avance, 60 au plus par série. Modifier une
occurrence la marque comme exception (`is_exception`) sans toucher aux autres. Arrêter une série annule les séances
prévues à partir d'une date (motif obligatoire) ; les séances faites restent. On ne supprime jamais une séance : on
l'annule avec un motif, et une séance faite ou annulée est figée (déclencheur PostgreSQL).
**Conséquence.** Chaque séance est une vraie ligne. Les présences (11), les heures (09) et les contraintes
d'exclusion s'appuient dessus sans recalculer une règle.

## D-39 — Conflits bloquants et avertissements forçables (Proposée le 11/12/2026, module 10 — à valider)

**Contexte.** Le prompt demande de détecter les conflits et de permettre de « forcer avec motif ».
**Décision.**

- **Bloquants**, jamais forçables :
  - même salle, même enseignant ou même classe sur un créneau qui se chevauche ;
  - salle réservée sur ce créneau ;
  - séance hors des dates de l'emploi du temps ;
  - salle archivée.
- **Avertissements**, forçables avec un motif par `schedules.conflict.override`. Le motif et les avertissements sont
  enregistrés sur la séance et dans l'audit :
  - capacité de la salle inférieure à l'effectif inscrit ;
  - enseignant indisponible ;
  - hors des disponibilités qu'il a déclarées ;
  - volume prévu de l'affectation dépassé.
- **Trois niveaux de contrôle** :
  - un contrôle préalable sans écriture (`…/check`), utilisé par l'écran ;
  - un nouveau contrôle dans la transaction, sous verrous consultatifs PostgreSQL (enseignant, classe, salle) ;
  - des contraintes d'exclusion GiST qui refusent tout chevauchement de séances non annulées, même hors API.

**Conséquence.** Deux enregistrements simultanés ne peuvent pas créer un double cours. Le client peut demander de
reclasser un avertissement en bloquant, ou l'inverse : la liste est dans `schedule-conflicts.ts`.

## D-40 — Pas de brouillon ni de publication (Proposée le 11/12/2026, module 10 — à valider)

**Contexte.** Rien dans le PRD ne parle d'un circuit brouillon → publication des emplois du temps.
**Décision.**

- Une séance enregistrée est visible tout de suite par les personnes de sa portée :
  - l'enseignant : ses séances et ses classes ;
  - l'étudiant et le parent : la classe.
- Chaque création, déplacement ou annulation émet `schedule.changed`. Le module 16 l'utilisera pour prévenir les
  personnes concernées.
- Un emploi du temps est créé par classe et par année académique (ou par période). Il est archivé, jamais supprimé.

**Conséquence.** Préparer l'emploi du temps du semestre suivant revient à créer l'emploi du temps de la période
suivante. Si l'établissement veut préparer sans montrer, il faudra ajouter un statut.

## D-41 — Remplacement et séance faite (Proposée le 11/12/2026, module 10 — à valider)

**Contexte.** Le prompt cite le remplacement d'un enseignant et le lien avec les heures (module 09).
**Décision.**

- **Remplacement** : un enseignant est remplacé sur une séance par une autre affectation en cours de la même classe et
  de la même matière. Le remplaçant doit donc d'abord être affecté.
- **Séance faite** : une fois la séance commencée, son enseignant (ou la direction) la marque « faite ». Sa durée
  devient alors des heures « à valider » du module 09 (`source = schedule`, une seule fois par séance). La validation
  par la direction des études reste obligatoire (D-36).

**Conséquence.** Les vacations comptent les séances faites sans double saisie. Les déclarations manuelles restent
possibles pour ce qui n'est pas dans l'emploi du temps.

## D-42 — Exports et réservations de salles (Proposée le 11/12/2026, module 10 — à valider)

**Décision.**

- **Export PDF** : il reprend la sélection affichée sous forme de liste chronologique (jour, horaire, matière, classe,
  enseignant, salle), avec le moteur de tableaux du module 08. Ce n'est pas une grille hebdomadaire.
- **Export iCal** : horaires en UTC, pour les agendas des téléphones.
- **Réservations de salles** (examen, réunion) :
  - elles sont gérées avec `schedules.schedule.manage` et ne sont jamais supprimées : on les annule avec un motif ;
  - une réservation est refusée sur un créneau où la salle a cours (`ROOM_BUSY`), et un cours est refusé sur une salle
    réservée.

**Conséquence.** Une grille PDF imprimable pourra s'ajouter si IUP-Santé en a besoin pour l'affichage.

## D-43 — Qui fait l'appel et qui le corrige (Proposée le 11/12/2026, module 11 — à valider)

**Contexte.** Le prompt cite l'appel par l'enseignant, une « interface surveillant » et la correction par la
direction ou la scolarité. Le catalogue de permissions n'a pas de rôle « surveillant ».
**Décision.**

- **Appel** (`attendance.record.take`) : seul l'enseignant de la séance (affectation de la séance, ou remplaçant
  D-41). Un autre enseignant reçoit `404`.
- **Surveillance** : tout titulaire de `attendance.record.correct` (DG, DE, scolarité) peut saisir l'appel de
  n'importe quelle séance avant le verrouillage, par la route `PUT /attendance/sessions/:id/supervision`. La méthode
  enregistrée est `supervisor`. Un futur rôle « Surveillant » recevra simplement `attendance.record.read` et
  `attendance.record.correct`.
- **Ouverture** : l'appel s'ouvre 30 minutes avant le début de la séance. Pas d'appel sur une séance annulée.
- **Verrouillage** : l'appel reste modifiable librement jusqu'à `fin de séance + délai` (réglage par établissement,
  48 h par défaut). Après, seule une **correction motivée** (`attendance.record.correct`) change un statut. Elle est
  tracée dans `attendance_corrections` (ancienne et nouvelle valeur, auteur, motif, ajout seul).

**Conséquence.** Pas de rôle supplémentaire à créer maintenant. Si IUP-Santé a des surveillants sans droit de
correction après verrouillage, il faudra séparer une permission `attendance.record.supervise`.

## D-44 — Pointage par QR code (Proposée le 11/12/2026, module 11 — à valider)

**Décision.**

- L'enseignant ouvre le pointage QR pour sa séance (1 à 60 minutes, 10 par défaut). Chaque séance a un **secret propre**. Le jeton
  `<séance>.<fenêtre>.<signature HMAC>` change toutes les **30 secondes** ; la fenêtre précédente est encore acceptée
  (marge de lecture), les plus anciennes répondent `QR_EXPIRED`. Une photo du QR envoyée à un absent devient donc
  inutilisable en moins d'une minute.
- Le QR encode `APP_URL/pointer?t=<jeton>` : l'étudiant le scanne avec l'appareil photo de son téléphone, se
  connecte si besoin, et sa présence est enregistrée. **Un seul pointage par étudiant et par séance**
  (`QR_ALREADY_USED`) ; un étudiant hors de la classe reçoit `403 NOT_IN_CLASS`.
- Pointage après la tolérance (réglage, 15 min par défaut) : **retard**, avec les minutes calculées.
- L'appel manuel de l'enseignant ne remplace pas un « présent » obtenu par QR par « absent » ; il peut le passer en
  retard.
- La **biométrie** n'est pas faite : la méthode `AttendanceMethod` est extensible et la route de pointage pourra
  recevoir un autre type de preuve.

**Conséquence.** Pas de géolocalisation : un étudiant présent peut toujours relayer le QR en direct à un camarade
proche. C'est une limite connue, acceptable selon nous pour un premier usage.

## D-45 — Justificatifs, seuils et alertes (Proposée le 11/12/2026, module 11 — à valider)

**Décision.**

- **Justificatif** : déposé par l'étudiant (ou le parent) pour une période de 92 jours au plus, avec un motif et une
  pièce facultative (PDF ou image). Examiné une seule fois par `attendance.justification.review` : un refus exige un
  commentaire ; un justificatif examiné est figé (déclencheur).
- **Effet d'une acceptation** : les absences de la période deviennent « excusées » par des corrections tracées
  (motif « justificatif accepté ») ; les retards restent des retards mais sont marqués justifiés. Les appels faits
  ensuite sur la période excusent directement l'étudiant.
- **Seuils** : un jeu par défaut (toutes formations) et un jeu facultatif par formation, qui le remplace.
  Trois seuils, chacun facultatif : absences non justifiées, taux d'absence non justifiée (calculé à partir de
  5 séances appelées) et retards, comptés sur l'année académique.
- **Alerte** : quand un seuil est atteint, une alerte est enregistrée **une seule fois** par étudiant, année et type,
  avec l'événement `attendance.threshold_reached` (que le module 16 transformera en notification). Une alerte n'est
  jamais retirée, même si une absence est ensuite excusée : elle reste un fait daté.
- Les seuils du seed de démonstration (10 absences, 20 %, 8 retards) sont des valeurs d'exemple, à remplacer par le
  règlement d'IUP-Santé.

**Conséquence.** Aucune sanction automatique : l'alerte informe, la décision reste humaine (CLAUDE.md §5.10).

## D-46 — Sélecteur de campus du header (Proposée le 11/12/2026, module 05 — à valider)

**Contexte.** Le prompt 05 demande un sélecteur de campus « si l'utilisateur en a plusieurs ». IUP-Santé n'a peut-être
qu'un campus (question 9).
**Décision.**

- Le sélecteur n'apparaît que si l'établissement a **au moins deux campus actifs**. Il est proposé à tout membre.
- Le campus choisi (ou « Tous les campus ») est mémorisé dans la session, comme l'année académique, et remis à zéro
  au changement d'établissement.
- Il sert de **filtre par défaut** aux listes de classes, d'étudiants (inscription de l'année), de départements et
  de salles. Un filtre `campusId` explicite reste prioritaire.
- Ce n'est **pas** une restriction d'accès : la portée par campus d'un rôle (`scopeType = campus`) reste l'affaire
  du contrôle des permissions.

**Conséquence.** Le tableau de bord et les emplois du temps ne sont pas encore filtrés par campus. On les ajoutera si
l'établissement travaille réellement sur plusieurs sites.

## D-47 — Cycle d'une évaluation, verrouillage et corrections (Proposée le 11/12/2026, module 12 — à valider)

**Décision.**

- **Statuts** : brouillon → saisie ouverte → saisie close → validée. L'enseignant (ou la direction) ouvre et clôt la
  saisie ; une saisie close peut être rouverte tant qu'elle n'est pas validée.
- **Validation** (`grades.grade.validate`, DG et DE) : seulement après clôture. Elle verrouille toutes les notes de
  l'évaluation (`locked_at`) et recalcule les moyennes de la matière.
- **Verrou en base** : un déclencheur refuse toute modification ou suppression d'une note verrouillée, sauf dans la
  transaction qui applique une correction approuvée (`set_config('educore.grade_correction', 'on', true)`). Avant
  validation, une note mal saisie peut être effacée : elle redevient « non saisie ».
- **Correction** : demandée par l'enseignant de la matière ou la direction des études (`grades.correction.request`),
  avec la nouvelle note et un motif ; une seule demande en attente par note. Elle est approuvée ou refusée (motif
  obligatoire) par `grades.correction.approve`, **jamais par son auteur**. L'ancienne et la nouvelle note, l'auteur,
  le validateur et les dates sont conservés (`grade_corrections`, figée une fois examinée) et l'audit est écrit.

**Conséquence.** Une validation ne peut pas être annulée : toute erreur passe par une correction tracée (CLAUDE.md
§5.5).

## D-48 — Barèmes et composantes (Proposée le 11/12/2026, module 12 — à valider)

**Décision.**

- **Barèmes** par établissement : numériques (/10, /20, /100, %) ou par niveaux (A, B, C…, acquis…). Chaque niveau
  porte une valeur en fraction de la note maximale, ou « non compté » (compétences sans effet sur les moyennes).
  Gérés par la direction (`grades.assessment.manage` en droit complet). Un barème utilisé ne change plus que de nom ;
  il s'archive sans être supprimé. Le seed propose /20, /10, /100, %, A à E et acquis / non acquis.
- **Composante** : chaque évaluation est rattachée à une composante de la règle de calcul de la formation (module 04,
  ex. contrôle continu, examen). Une évaluation est refusée si aucune règle ne s'applique ou si la composante n'existe
  pas dans la règle.
- **Note de composante** : moyenne des évaluations validées de cette composante, pondérée par leurs coefficients,
  après conversion proportionnelle de chaque barème vers celui de la règle. Absent compte 0, dispensé ne compte pas.
  Ce calcul est dans `@educore/shared` (grading), comme le reste du moteur ; tout le reste (poids des composantes,
  note manquante, rattrapage, arrondi, seuils) vient de la règle.
- **Rattrapage** : les évaluations d'une session de rattrapage donnent la note de seconde session, traitée selon la
  politique de la règle (meilleure note, remplacement, plafond).

## D-49 — Sessions d'examen (Proposée le 11/12/2026, module 12 — à valider)

**Décision.**

- Une **épreuve** est une évaluation de type examen rattachée à la session, avec son créneau, sa salle et ses
  surveillants (enseignants). Ses notes sont saisies par l'enseignant affecté, comme toute évaluation.
- **Candidats** : générés à partir des étudiants inscrits dans les classes des épreuves (sans doublon). Une exclusion
  exige un motif et se lève ; un candidat n'est jamais supprimé.
- L'option « exclure les non à jour de paiement » est enregistrée (désactivée par défaut) mais **n'exclut personne**
  tant que le module Finances (14-15) n'existe pas.
- **Documents** : feuille d'émargement par épreuve et convocations (toutes, ou d'un candidat), au format tableau du
  moteur de documents (module 08).
- Les salles d'examen ne sont pas encore contrôlées contre l'emploi du temps (module 10) : à ajouter si besoin.

## D-50 — Moyennes de matière en cache (Proposée le 11/12/2026, module 12 — à valider)

**Décision.**

- Une moyenne par étudiant, classe et matière (`subject_averages`), calculée par le moteur à partir des seules
  évaluations **validées**, avec l'identifiant et la **version** de la règle utilisée, et les notes de composantes
  données au moteur (traçabilité).
- Recalcul à la validation d'une évaluation, à l'approbation d'une correction, et à la demande (direction) après une
  nouvelle version de la règle. Événement `grades.averages_computed`.
- Les moyennes d'UE, de période et d'année, les crédits et les décisions relèvent des délibérations (module 13), qui
  réutiliseront le même moteur.

## D-51 — Qui saisit, qui voit (Proposée le 11/12/2026, module 12 — à valider)

**Décision.**

- **Saisie** : seul l'enseignant affecté à la classe et à la matière (affectation en cours, module 09) saisit, même si
  un autre rôle détient `grades.grade.enter` ; la direction lit, valide et corrige par demande.
- **Lecture** : direction et scolarité voient tout ; l'enseignant voit les évaluations de ses affectations ;
  l'étudiant et le parent ne voient, sur la fiche, que les évaluations **validées** (pas les notes en cours de
  saisie).
- Pas de publication séparée des notes : la publication des résultats (moyennes, décisions) est l'affaire du module 13.

## D-52 — Examen et rattrapage notés par UE, responsable d'UE (Proposée le 11/12/2026, module 13 — à valider)

**Contexte.** Le relevé d'IUP-Santé note l'évaluation formative (EF) par élément constitutif, mais l'évaluation
sommative (ES) et la 2e session **une fois par UE** (EF 40 %, ES 60 %). EC2LT et ESMT notent par matière. Demande de
la direction : « ajoute l'examen au niveau de l'UE, saisi par le responsable ».

**Décision.**

- Une composante de la règle de calcul a un **niveau** : matière (défaut) ou UE ; le rattrapage aussi. Préréglage
  `lmd_unit_exam` : EF par matière 40 %, ES par UE 60 %, rattrapage d'UE (meilleure note, sans plafond).
- Une évaluation porte sur une matière **ou** sur une UE (contrainte en base). Les notes d'UE sont calculées dans
  `unit_marks` (règle et version), comme les moyennes de matière.
- Un **responsable d'UE** par classe (`unit_responsibles`), désigné par la direction parmi les enseignants de l'UE ;
  lui seul crée et saisit l'examen d'UE. La direction valide comme pour les autres évaluations.
- Moyenne de l'UE = Σ part × note, la part « matières » étant la moyenne des matières de l'UE.

## D-53 — Relevés « page entière » au modèle de l'établissement (Proposée le 11/12/2026, module 13 — à valider)

**Contexte.** « Le client veut exactement ce qui est sur les notes » : chaque école a son propre relevé (IUP-Santé,
EC2LT, ESMT ont été fournis).

**Décision.**

- Les relevés et l'attestation sont des modèles **page entière** : aucun en-tête EDUCORE, le texte du modèle
  construit toute la page (logo, bandeaux, cadre, colonnes) avec les variables `images.logo`, `images.signature`,
  `images.qr`, `document.number`… Le langage des modèles gagne les boucles `{{#each}}` (UE, matières, périodes).
- Trois relevés par défaut, chacun calqué sur un modèle reçu : détail par UE avec EF/ES et sessions (IUP-Santé),
  moyennes, coefficients et rangs (EC2LT), bulletin par bloc avec résultats de la classe et récapitulatif annuel
  (ESMT). L'établissement choisit le sien dans les réglages des délibérations, puis le personnalise (Documents →
  Modèles) pour le reproduire à l'identique.
- Le code-barres du bulletin ESMT est remplacé par le QR de vérification (même usage, D-31).

## D-54 — Étapes d'une délibération (Proposée le 11/12/2026, module 13 — à valider)

**Décision.**

- Neuf étapes (PRD §8.5) : saisie → vérification → saisie close → moyennes calculées → résultats préparés → réunion du
  jury → décisions → validation officielle → publication. Une délibération par classe, période (ou année) et session.
- Contrôles : saisie close seulement si toutes les évaluations de la période sont validées ; préparation seulement
  avec une date de réunion et un président ; décisions arrêtées seulement sans étudiant « en attente ».
- Retour à l'étape précédente possible jusqu'aux décisions. La **validation officielle** (`deliberations.decision.validate`)
  verrouille les résultats, en base (déclencheur) comme dans l'API ; la publication les rend visibles aux étudiants.
- **Réouverture** exceptionnelle (DG seul, `deliberations.deliberation.reopen`) : motif obligatoire, retour à la
  réunion du jury, dépublication, révocation des relevés, attestations et PV déjà émis ; compteur de réouvertures.
- Suppression (logique) seulement avant la clôture de la saisie. Historique des étapes et des décisions en ajout seul.

## D-55 — Calcul et propositions au jury (Proposée le 11/12/2026, module 13 — à valider)

**Décision.**

- Les résultats sont calculés par le moteur `@educore/shared` avec la règle de la formation (aucune formule dans le
  module) ; règle, version et structure de la maquette sont figées dans la délibération.
- Session de rattrapage : les notes de rattrapage ne sont prises en compte que dans une délibération « rattrapage ».
  UE acquises une année précédente (redoublants) : capitalisées si la règle le prévoit, retrouvées par leur code.
- Proposition : période validée ou compensée → admis ; échec → rattrapage si l'établissement en organise, sinon
  ajourné. Année : admis, validation conditionnelle (passage avec dettes), rattrapage ou redoublement.
- Mentions paramétrées (Passable 10, Assez bien 12, Bien 14, Très bien 16 par défaut) ; cas limite signalé à moins de
  0,5 point du seuil (réglable) ; rangs à égalité partagée.
- Le jury peut s'écarter de la proposition ou accorder des **points de jury** (5 au plus, moyenne plafonnée au barème) :
  motif obligatoire, historique (avant, après, auteur, motif). Appréciations au choix dans une liste réglable.

## D-56 — Relevés, attestations et PV émis (Proposée le 11/12/2026, module 13 — à valider)

**Décision.**

- Les documents ne se délivrent qu'après la validation officielle, à partir des résultats figés : rien n'est recalculé
  à l'impression. Un relevé est émis une fois (numéro, empreinte, QR) puis réutilisé tant qu'il n'est pas révoqué.
- Impression d'une classe : chaque relevé est émis puis réuni dans un seul PDF (200 au plus, sans file d'attente tant
  que Redis n'est pas déployé, comme D-32).
- Attestation de réussite : délibération **annuelle**, étudiant admis. Procès-verbal numéroté avec le jury et toutes
  les décisions ; listes des admis et des non-admis (PDF non enregistrés).
- Numérotation : celle des documents de l'établissement (module 02). Le format propre à l'attestation d'IUP-Santé
  (`AA2425LSIO-I_A081` : année, code de la formation, numéro) reste à confirmer (question 13).
- Absences du bulletin : absences et absences excusées de l'étudiant sur la période (module 11).
- **Un relevé par semestre, sur une seule page** : la délibération annuelle ne délivre pas de relevé (elle délivre
  l'attestation, le PV et les listes) ; une année = deux relevés (S1, S2). Quand un semestre compte beaucoup d'UE, la
  page est réduite uniformément pour tenir sur une page, sans changer la mise en page du modèle.

## D-57 — Qui voit les résultats (Proposée le 11/12/2026, module 13 — à valider)

**Décision.**

- Direction des études et DG : tout ; scolarité : lecture ; enseignant : délibérations des classes où il intervient,
  sans rien modifier.
- Étudiant et parent : résultats **publiés** seulement (fiche « Mes notes »), avec le téléchargement du relevé et, le
  cas échéant, de l'attestation. Un résultat dépublié par une réouverture disparaît de leur espace.
- Passage proposé après validation (niveau suivant pour les admis, même niveau pour les redoublants) : une liste
  pour la réinscription en masse du module 07, jamais une inscription automatique.

## D-58 — Statuts d'une facture, « en retard » calculé (Proposée le 11/12/2026, module 14 — à valider)

**Décision.**

- Statuts enregistrés : brouillon, émise, partiellement payée, payée, annulée. « En retard » n'est pas stocké : une
  facture émise ou partiellement payée est en retard dès qu'une échéance dont la date est passée n'est pas réglée.
  Aucun traitement de nuit n'est donc nécessaire pour faire passer les factures en retard.
- Imputation : les avoirs (et remises sur facture émise) allègent les **dernières** échéances ; les paiements
  (module 15) règlent les **premières**. Un avoir qui solde une facture sans paiement la fait passer « annulée ».
- Un brouillon n'a pas de numéro ; le numéro (séquence `invoice` ou `credit_note`, sans trou, attribué dans la
  transaction d'émission) est donné à l'émission. Un brouillon annulé ne consomme aucun numéro.

## D-59 — Facture émise immuable, avoirs et annulations (Proposée le 11/12/2026, module 14 — à valider)

**Décision.**

- Une facture émise ne se modifie plus (API et déclencheur PostgreSQL) ; elle ne se supprime jamais (même brouillon :
  on l'annule avec un motif). Lignes et échéances ne changent que tant que la facture est un brouillon.
- Correction : **avoir** (document distinct, numéroté, motif obligatoire) dans la limite du reste dû ; ce qui est déjà
  payé ne se « crédite » pas, il se rembourse (module 15). Puis, si besoin, nouvelle facture.
- Annuler une facture émise = avoir du reste dû ; refusé si des paiements y sont affectés (les annuler d'abord).
  Une facture payée est donc définitive. Un avoir émis est définitif.

## D-60 — Choix de la grille tarifaire et facturation automatique (Proposée le 11/12/2026, module 14 — à valider)

**Décision.**

- Une grille s'applique à une année et, au choix, à une formation, un niveau, une catégorie d'étudiant et des types
  d'inscription (vide = tous). À l'inscription, la grille active **la plus précise** l'emporte (niveau > formation >
  catégorie > type d'inscription ; à égalité, la plus ancienne), avec son plan d'échéances par défaut.
- Le module 07 publie `students.enrollment_created` ; le module 14 facture à sa réception (une seule facture
  automatique vivante par inscription, garantie par un index unique). Pas de facture automatique pour une suspension
  ou une réintégration, ni sans grille correspondante (la facturation reste alors manuelle).
- Réglages : facturation automatique (oui par défaut) et émission immédiate (oui par défaut ; sinon brouillon à
  vérifier).
- Frais « non échelonnés » (dossier, inscription) : exigés en entier à la première échéance ; les autres sont
  répartis selon les parts du plan (points de base), le reste de la division allant à la dernière échéance : aucun
  arrondi ne perd ni ne crée de franc.
- La **catégorie tarifaire** de l'étudiant (nationale, étrangère…) est un champ du dossier, choisi dans une liste
  définie dans les réglages financiers.

## D-61 — Remises, bourses et seuil de validation (Proposée le 11/12/2026, module 14 — à valider)

**Décision.**

- Une seule table pour les remises, bourses, exonérations, remises commerciales et prises en charge (le type les
  distingue) ; chaque remise vise **une facture** (et éventuellement un type de frais), en montant ou en pourcentage
  (arrondi au franc inférieur), avec une justification obligatoire et une pièce jointe facultative.
- Sous le seuil des réglages (100 000 FCFA par défaut), la remise s'applique dès sa saisie ; à partir du seuil, elle
  attend la validation d'un responsable habilité (`finance.discount.approve`) **autre que le demandeur**. Refus et
  annulation motivés. Les demandes en attente réservent leur montant sur le reste dû.
- Appliquée : ligne négative sur un brouillon, **avoir** sur une facture émise.
- Prise en charge par un tiers payeur : avoir pour l'étudiant **et** facture du même montant adressée au tiers payeur
  (l'étudiant reste le bénéficiaire). Les tiers payeurs (entreprises, organismes, État) sont gérés par la comptabilité.
- Question ouverte : faut-il réserver la validation au DG au-delà d'un second seuil ? (aujourd'hui : tout détenteur
  de la permission, sauf le demandeur).

## D-62 — Référence du paiement = numéro de reçu (Proposée le 11/12/2026, module 15 — à valider)

**Décision.**

- Chaque paiement reçoit à l'enregistrement une référence unique tirée de la séquence « Reçus » de l'établissement
  (`REC-{YYYY}-{SEQ:6}` par défaut, configurable) : c'est aussi le numéro du reçu.
- Le reçu est un document officiel du registre (module 08) : montant en chiffres et en lettres, QR de vérification
  publique. Il est émis après la validation de la transaction ; s'il manque (échec du rendu), il est régénéré à la
  demande avec le même numéro. L'annulation d'un paiement révoque son reçu.

## D-63 — Affectation au niveau de la facture ; trop-perçu = part non affectée (Proposée le 11/12/2026, module 15 — à valider)

**Décision.**

- Un paiement s'affecte à des **factures** ; les échéances sont réglées implicitement, de la plus ancienne à la plus
  récente. Sans choix explicite, le paiement règle d'abord les échéances les plus anciennes des factures ouvertes de
  l'étudiant, **hors factures adressées à un tiers payeur**.
- Pas de table `student_credits` : le **trop-perçu** est la part d'un paiement ni affectée ni remboursée
  (`amount − allocated − refunded`, contrainte `CHECK` en base). Il peut être affecté plus tard ou remboursé.
- Les affectations sont en **ajout seul** : une libération (avoir, annulation) s'écrit en montant négatif. Verrous
  dans l'ordre factures puis paiement, ce qui exclut tout dépassement du reste dû même avec des saisies simultanées.

## D-64 — Avoir sur une facture déjà réglée (Proposée le 11/12/2026, module 15 — à valider)

**Décision.** Un avoir est possible sur une facture ouverte ou payée, dans la limite du total non encore crédité. Si le
payé dépasse alors le nouveau reste dû, l'excédent est libéré des paiements les plus récents et devient un trop-perçu,
remboursable. (D-59 limitait l'avoir au reste dû tant que les paiements n'existaient pas.)

## D-65 — Remboursements (Proposée le 11/12/2026, module 15 — à valider)

**Décision.** Un remboursement porte sur le trop-perçu d'un paiement. Le montant est **réservé** dès la demande, validé
par un détenteur de `finance.refund.approve` **autre que le demandeur** (DG par défaut), puis versé (en espèces : depuis
la caisse ouverte du caissier, avec contrôle du solde). Refus et annulation motivés libèrent la réservation.

## D-66 — Caisses et sessions (Proposée le 11/12/2026, module 15 — à valider)

**Décision.**

- Une caisse (éventuellement rattachée à un campus) n'a qu'une session ouverte à la fois, et un caissier qu'une session
  ouverte (index uniques partiels). Ouverture avec un fond de caisse.
- Un paiement en **espèces** exige la session ouverte du caissier qui le saisit ; il s'inscrit comme recette. Les
  dépenses autorisées sont des sorties numérotées (pièces de caisse `PC-…`), refusées au-delà du solde.
- Un paiement en espèces ne s'annule que tant que sa session est ouverte (contre-passation dans la caisse).
- Clôture : montant compté, écart = compté − théorique, observation obligatoire en cas d'écart ; une session close est
  figée (déclencheur). Journal de caisse en PDF.
- Le DG supervise (caisses, sessions, journaux) sans encaisser : `finance.cash.operate` est réservé au comptable/caissier.

## D-67 — Paiement en ligne : Wave d'abord, Orange Money en attente (Proposée le 11/12/2026, module 15 — à valider)

**Décision.**

- Interface `PaymentProvider` commune. **Wave** : API Checkout officielle (session de paiement, redirection, webhook
  signé HMAC-SHA256 avec horodatage, fenêtre de 5 minutes, comparaison à temps constant). Idempotence par identifiant
  d'événement (`payment_provider_events`) ; le paiement n'est enregistré qu'à la confirmation serveur, après contrôle du
  montant et de la devise. La page de retour interroge le serveur, jamais le paramètre de l'adresse.
- **Orange Money** reste indisponible (message clair) tant que la spécification marchande de Sonatel et les clés ne sont
  pas fournies. Aucun succès simulé sans clés.
- Clés dans `.env` (un compte marchand par déploiement). Les webhooks à signature invalide sont refusés (401) et
  journalisés par l'application, pas stockés.

## D-68 — Relances et retards sans file d'attente (Proposée le 11/12/2026, module 15 — à valider)

**Décision.** Tant que Redis/BullMQ n'est pas déployé (D-24, D-32), un minuteur de l'API (`FINANCE_JOBS_MS`, 1 h par
défaut, 0 = désactivé) détecte les échéances dépassées et envoie les relances automatiques. L'idempotence vient des
contraintes uniques : `finance.payment_overdue` est publié une fois par échéance (`overdue_notices`), une relance par
palier et par échéance (`payment_reminders`). Paliers réglables (J+7 et J+30 par défaut). Canaux : notification et
e-mail (SMS au module 16) ; lien de la notification vide jusqu'au portail étudiant (module 17).

## D-69 — Catalogue des événements et modèles personnalisables (Proposée le 11/12/2026, module 16 — à valider)

**Décision.** La liste des événements notifiés vit dans le code (`packages/validation/src/communication.ts`) avec,
pour chacun, ses destinataires, ses variables et un modèle par défaut par canal (notification, e-mail, SMS, WhatsApp).
L'établissement remplace un modèle événement par événement et canal par canal (`notification_templates`) ; une ligne
personnalisée active ou désactive aussi le canal. Les variables s'écrivent `{{prenom}}`, sans logique ; une variable
inconnue est refusée à l'enregistrement et signalée dans l'aperçu. Signature et logo des e-mails dans
`communication_settings`.

**Pourquoi.** Les événements viennent des autres modules : les ajouter en base n'aurait aucun effet sans code. Un
langage de modèle sans logique reste sûr et compréhensible par le secrétariat.

## D-70 — File d'envoi en base (Proposée le 11/12/2026, module 16 — à valider)

**Décision.** Les envois externes sont des lignes `notification_deliveries` écrites dans la transaction de
l'événement, puis traitées par un minuteur de l'API (`NOTIFICATIONS_POLL_MS`, 5 s ; 0 = désactivé) via une fonction
`SECURITY DEFINER` (`FOR UPDATE SKIP LOCKED`, sûre à plusieurs instances). Reprises à 1, 5, 15, 60 et 180 min, abandon
après 6 tentatives ou sur une erreur définitive (adresse refusée, 4xx) ; un canal non configuré donne « Non envoyé »
avec la raison. Journal consultable et relance manuelle. Remplace BullMQ tant que Redis n'est pas déployé (comme
D-32, D-68).

## D-71 — Canaux et fournisseurs (Proposée le 11/12/2026, module 16 — à valider)

**Décision.** E-mail : SMTP existant, HTML sobre avec logo inclus et signature. SMS : API SMS d'Orange Developer
(`SMS_PROVIDER=orange`, clés `ORANGE_SMS_*`). WhatsApp : API Cloud de Meta (WhatsApp Business) avec **un** modèle
approuvé à un paramètre de corps (`WHATSAPP_TEMPLATE_NAME`), seul moyen d'écrire en premier à un utilisateur. Numéros
normalisés en E.164 (+221 par défaut). Les SMS sont ramenés à l'alphabet GSM (espaces insécables, apostrophes
typographiques) et coupés à 459 caractères. Aucun envoi simulé : sans clés, le canal est indisponible.

## D-72 — Destinataires et préférences (Proposée le 11/12/2026, module 16 — à valider)

**Décision.** Destinataires calculés par événement : l'étudiant et ses parents/tuteurs **selon l'autorisation du
lien** (finances, résultats, présences ; tous pour l'inscription ; aucun pour un document personnel) ; enseignants
concernés (emploi du temps) ; responsables = détenteurs de la permission en droit complet au niveau établissement
(nouvelle candidature). Préférences par utilisateur, événement et canal ; les événements obligatoires (inscription,
suivi de candidature, retard et relance de paiement, seuil d'absences) les ignorent. Annonces : la notification
interne part toujours, les canaux externes sont choisis à la publication ; le public « personnel » ne dépend pas de la
portée (et « tout le monde » ne l'inclut qu'à l'échelle de l'établissement) ; l'enseignant ne publie que pour ses
classes et jamais au personnel. Une annonce est retirée avec motif, jamais supprimée.

## D-73 — Messagerie (Proposée le 11/12/2026, module 16 — à valider)

**Décision.** Conversations à plusieurs participants (20 au plus). Contacts : droit complet → tout membre actif ;
enseignant → personnel et étudiants de ses classes ; étudiant → personnel et ses enseignants ; parent → personnel.
Un participant peut toujours répondre. Messages en ajout seul, contenu non écrit dans le journal d'audit (vie
privée) ; un non-participant reçoit 404. Chaque message notifie les autres participants (`communication.message`).

## D-74 — Cloche en temps réel (Proposée le 11/12/2026, module 16 — à valider)

**Décision.** Flux SSE `GET /notifications/stream` : compteur et dernières notifications à l'ouverture, à chaque
notification créée par cette instance (signal en mémoire) et toutes les 30 s (autres instances). Le navigateur repasse
au rafraîchissement chaque minute si le flux est coupé. Les liens vers les écrans de l'étudiant et du parent restent
vides jusqu'au portail (module 17).

## D-75 — Droits des liens tuteurs appliqués partout (Proposée le 12/12/2026, module 17 — à valider)

**Constat.** Avant le module 17, les autorisations d'un lien parent/tuteur (résultats, présences, finances) ne
filtraient que les notifications (D-72) : un parent sans droit « finances » pouvait lire les factures par l'API.
**Décision.** La portée des dossiers prend un sujet (`results`, `attendance`, `finance`) : notes, résultats et
relevés, présences et justificatifs, factures, paiements, paiement en ligne, remises, remboursements et relances ne
portent, pour un tuteur, que sur les enfants dont le lien autorise ce sujet ; sinon `404`. Le dossier lui-même
(identité, classe) et les documents délivrés restent visibles de tout tuteur lié.

## D-76 — Confidentialité de l'étudiant majeur (Proposée le 12/12/2026, module 17 — à valider, question 8)

**Décision.** Réglage par établissement (`portal_settings`) : « l'étudiant majeur peut restreindre l'accès de ses
tuteurs » (activé par défaut) et âge de la majorité (18 ans par défaut, 15 à 25). L'étudiant qui a atteint cet âge
(date de naissance, jour civil à Dakar) active ou coupe, pour chaque tuteur, les droits résultats / présences /
finances : ce sont les mêmes autorisations que celles réglées par la scolarité (D-75), tracées dans l'audit
(`students.guardian.rights_restricted`). Sans date de naissance, ou mineur, ou réglage fermé : lecture seule. Par
défaut l'accès des parents reste donc **ouvert** tant que l'étudiant ne le restreint pas.

## D-77 — Supports de cours (Proposée le 12/12/2026, module 17 — à valider)

**Décision.** Table `course_materials` (classe, matière facultative, titre, description, fichier). Formats : PDF,
images, Word, PowerPoint, Excel (signature ZIP et dossier `word/`, `ppt/` ou `xl/` vérifiés), 25 Mo au plus,
analyse antivirus si branchée. Nouvelles permissions `academics.material.read` / `publish` (enseignant et étudiant
en policy). Le fichier est servi en pièce jointe après contrôle des droits. Retrait = suppression logique tracée.

## D-78 — Portails et application installable (Proposée le 12/12/2026, module 17 — à valider)

**Décision.** Trois portails `/etudiant`, `/enseignant`, `/parent`, pensés d'abord pour le téléphone (barre
d'onglets en bas, onglets en haut sur grand écran), qui réutilisent les API et écrans des modules (notes, présences,
finances, documents) : aucune règle métier côté web. `GET /portal/me` dit quels portails ouvre le compte (dossier
étudiant lié, profil enseignant, enfants liés) et s'il a un rôle de personnel ; après connexion, un compte sans rôle
de personnel arrive sur son portail, les autres gardent le back-office (entrées « Mes espaces »). Le parent choisit
l'enfant (`?enfant=`), qui suit la navigation ; une rubrique sans droit affiche un message au lieu d'appeler l'API.
Les notifications portent le lien du portail de chaque destinataire (`/etudiant/notes`,
`/parent/finances?enfant=…`, `/enseignant/emploi-du-temps`). PWA : manifeste, icônes, service worker minimal
(ressources statiques et page hors ligne ; aucune donnée de l'API en cache). Messagerie, annonces et « Mon compte »
restent les écrans communs.

## D-79 — Indicateurs déclarés par les modules (Proposée le 12/12/2026, module 18 — à valider)

**Décision.** Chaque module déclare ses indicateurs (`<module>.indicators.ts`) dans le registre commun : code,
libellé, catégorie (administratif, pédagogique, financier), permission, unité, forme (chiffre, répartition, série,
tableau, liste), filtres acceptés, place par défaut sur le tableau de bord. Le calcul est une requête SQL agrégée
dans `<module>-stats.repository.ts`, filtrée explicitement par `institution_id` (en plus de la RLS). Le module
reporting ne lit aucune table métier : il assemble, met en cache et exporte. Exception à la règle de dépendance :
les requêtes statistiques peuvent joindre en lecture seule les tables de structure (formations, niveaux, classes,
campus, matières) pour les libellés et les filtres. Un indicateur n'est visible que si l'utilisateur a sa permission
et que son module est activé. Un indicateur en erreur est journalisé et affiché vide, sans casser le rapport.

## D-80 — Cache des indicateurs (Proposée le 12/12/2026, module 18 — à valider)

**Décision.** Table `report_cache` : un résultat qui a coûté 300 ms ou plus est gardé 10 minutes pour le même
périmètre (établissement, indicateur, année, campus, formation, niveau, période) ; « Actualiser » (`refresh=1`)
recalcule. Pas de tâche BullMQ de précalcul : le test de charge (10 000 étudiants, plus de 100 000 opérations) tient
sous 2 s sans cache. La date du calcul est affichée.

## D-81 — Délibération de référence des taux de réussite (Proposée le 12/12/2026, module 18 — à valider)

**Décision.** Pour chaque classe, on retient la délibération annuelle si elle existe, sinon la dernière période
délibérée ; la session de rattrapage remplace la session normale. Seules les délibérations validées ou publiées
comptent. Réussite = admis ÷ étudiants délibérés ; échec = ajournés et exclus ÷ délibérés.

## D-82 — Définitions financières et d'admission (Proposée le 12/12/2026, module 18 — à valider)

**Décision.** Chiffre d'affaires = factures émises de l'année, net des avoirs ; encaissé = paiements valides de la
période, remboursements versés déduits, ou, dès qu'un filtre de structure est posé (campus, formation, niveau),
montants affectés aux factures de ce périmètre ; impayés = restant dû des factures émises de l'année ; en retard =
échéances dépassées non couvertes (même règle que le module 15) ; taux de recouvrement = réglé sur les factures de
l'année ÷ facturé net des avoirs. Taux d'admission = admis ÷ candidatures décidées (les dossiers en cours ne comptent
pas). Taux d'abandon = inscrits de l'année passés au statut « abandon » ÷ inscrits de l'année.

## D-83 — Palette EDUCORE en violet (Acceptée le 12/12/2026)

**Décision.** La marque EDUCORE passe du bleu au violet, partout (application, PDF, e-mails, exports Excel, icônes) :
violet nuit `#1E0B3D` (barre latérale, titres, texte), violet principal `#670CD7` (boutons, liens, graphiques ;
contraste d'environ 8:1 sur blanc), violet clair `#F4EEFD` (fonds, survols), violet nuit clair `#2E1460`. Vert, orange
et rouge restent les couleurs d'état. Remplace la palette bleue du PRD (§ Design) et de CLAUDE.md §8. Les couleurs
propres à chaque établissement (D-18) s'appliquent toujours par-dessus une fois connecté.

## D-84 — Code de connexion par e-mail au lieu d'une application d'authentification (Acceptée le 12/12/2026)

**Décision.** Le client ne veut pas d'application d'authentification (TOTP). Le second facteur devient un code à
6 chiffres envoyé par e-mail à chaque connexion, pour le Super Admin et les rôles sensibles (directeur, directeur des
études, comptable…) ; étudiants, parents et enseignants se connectent avec l'e-mail et le mot de passe. Le code part
dès la connexion ; il vaut 10 minutes, une seule fois, et seulement dans la session qui l'a demandé (empreinte
sha256 « session:code », jamais le code en clair) ; on peut en redemander un après 1 minute ; 5 essais faux
détruisent le code et verrouillent le compte (verrouillage progressif existant). Un e-mail non envoyé est signalé
(503) sans simulation. Routes `mfa/setup` et `mfa/activate`, codes de secours et état `mfa_setup_required` retirés.
Remplace la partie MFA de D-07. **Conséquence** : la connexion des rôles sensibles dépend du serveur d'e-mails
(en production : celui des projets Sharay, `srv200.arobase360.com`, certificat vérifié).

## D-85 — Offres et abonnements : un établissement sans abonnement n'a aucune limite (Proposée le 13/12/2026, module 19 — à valider)

**Décision.** Le module 19 rend les offres (Starter, Pro, Enterprise…) administrables par le Super Admin : modules
inclus, limites (étudiants, campus, utilisateurs, stockage), prix en FCFA entiers, modules à la carte. Les limites
sont appliquées côté serveur au moment d'ajouter (`PlanLimitsService.assertCanAdd`, erreur `PLAN_LIMIT_REACHED` avec
un message clair) ; un module hors de l'offre est fermé comme un module désactivé (`MODULE_DISABLED`), sans toucher à
ses données. **Un établissement sans abonnement en cours (essai ou actif) n'a aucune limite et garde tous ses
modules** : c'est le cas d'IUP-Santé, client direct, qui n'a pas à souscrire d'offre. Un abonnement résilié ou expiré
rend donc l'accès complet : pour couper un client, on le **suspend** (motif obligatoire, réactivation à
l'identique). Les paiements d'abonnement s'annulent avec un motif, jamais supprimés. Le journal de sécurité de la
plateforme (lignes sans établissement) est lu par une fonction `SECURITY DEFINER` en lecture seule, sans « avant /
après ». L'accès exceptionnel aux données d'un établissement s'ouvre depuis la fiche de l'établissement (motif, 8 h
au plus, lecture seule) ; la direction le voit dans Établissement › Accès exceptionnels et peut le révoquer.

## D-86 — Établissement de démonstration en production (Acceptée le 12/12/2026)

**Décision.** Par exception à CLAUDE.md §5.3 (« données fictives seulement dans le seed de développement »), la
direction peut créer en production un établissement **séparé**, « IUP-Santé — Démo », rempli de données fictives pour
les démonstrations et les tests, avec la commande `seed-demo-institution.js`. Les données du vrai établissement ne sont
jamais touchées : tout est écrit dans l'établissement de démonstration (isolation par établissement et RLS). Les
comptes fictifs utilisent le domaine réservé `iup-demo.test` et des rôles non sensibles ; le mot de passe est
aléatoire et affiché une seule fois. **Conséquence** : la démo apparaît dans la liste des établissements du Super
Admin ; elle pourra être suspendue depuis la console (module 19).

## D-87 — Le site public d'IUP-Santé est servi par EDUCORE (Acceptée le 12/12/2026)

**Décision.** EDUCORE est la solution d'IUP-Santé : le site iupsante.sn (WordPress chez LWS) est repris à l'identique
dans `apps/web` (pages, menu, logo, couleurs, textes, images), aux mêmes adresses (`/institut`, `/formations`,
`/licence-en-biologie-medicale-lbm`…). Un visiteur sans session qui ouvre l'adresse principale voit l'accueil du site
(`/accueil`) ; le lien « EDUCORE » de la barre du haut mène à la connexion ; « Demande d'admission » ouvre le formulaire
de candidature d'EDUCORE dans la page du site, et les candidatures arrivent dans les admissions de l'établissement
`iup-sante`. Le contenu est dans `apps/web/src/site/content` (modifié par l'équipe, pas depuis le back-office), les
images dans `public/site/iup`. La page de présentation d'EDUCORE reste sur `/decouvrir`. La newsletter ouvre un e-mail
prérempli vers contact@iupsante.sn (pas de liste de diffusion simulée). **Conséquence** : le domaine iupsante.sn
basculera vers EDUCORE plus tard (DNS chez LWS) ; d'ici là le site est visible sur l'adresse d'EDUCORE.

## D-88 — Demande d'admission rapide depuis le site (Acceptée le 12/12/2026)

**Décision.** À la demande d'IUP-Santé, la page « Demande d'admission » du site reprend le formulaire unique de
iupsante.sn (identité, filière, diplôme, campus, consentement). À l'envoi, EDUCORE crée le compte candidat avec
l'e-mail, sans mot de passe utilisable : le candidat reçoit un lien (7 jours) pour choisir son mot de passe, qui
confirme aussi son adresse ; aucun mot de passe n'est envoyé par e-mail. Adresse déjà connue : la candidature est
rattachée au compte existant, sans le révéler dans la réponse. Le dossier est déposé aussitôt avec son numéro ; s'il
manque des pièces obligatoires, il est « à compléter » et le candidat les dépose depuis son espace. Champ piège et
5 envois par heure et par adresse IP contre les robots. Le campus (exigé quand l'établissement en a plusieurs) et le
consentement horodaté (toujours exigé) s'appliquent aussi à l'assistant de candidature. Un candidat non admis garde un
compte « candidat » sans accès aux données de l'école. **Conséquence** : durée de conservation des dossiers refusés à
fixer avec l'établissement (loi 2008-12).

## D-89 — Bibliothèque numérique avant la bibliothèque physique (Acceptée le 12/12/2026)

**Décision.** Le module 22 commence par la bibliothèque numérique demandée par IUP-Santé (celle de l'ancien site
ne fonctionnait plus) : documents (PDF lus en ligne, Word, PowerPoint…), vidéos et liens, classés par matière, ouverts à
tout l'établissement ou à certaines formations (`library_resources.program_ids`). Fichiers servis par l'API après
contrôle des droits. La direction et le directeur des études gèrent tout le catalogue ; un enseignant ajoute des
ressources et ne modifie que les siennes (`library.catalog.manage` en « policy ») ; l'étudiant voit les ressources
générales et celles de ses formations en cours. La page « Bibliothèque numérique » du site affiche ce catalogue après
connexion. Le catalogue physique (ISBN, exemplaires, prêts, retards, pénalités) viendra ensuite. **Limite** : un PDF
lisible à l'écran peut toujours être enregistré ; le téléchargement n'est pas mis en avant, sans être impossible.

## D-90 — Stages et extension santé : encadreurs externes, rotations et carnet (Acceptée le 13/12/2026)

**Décision.** Le module 21 (`internships`) porte le socle commun : partenaires (hôpitaux, centres de santé,
entreprises) avec convention, encadreurs, stages (statut prévu → en cours → terminé → validé, ou annulé avec motif),
présences, rapport, évaluations encadreur et tuteur, soutenance et note finale arrêtée par le responsable (la moyenne
des notes saisies n'est qu'une proposition). Le module 20 (`clinical`, permissions `health.*`, route `/clinical` car
`/health` est la sonde de l'API) ajoute les services hospitaliers et leur capacité simultanée, contrôlée à chaque
affectation (stages de tous les plans), les plans de rotations d'une classe (répartition proposée en décalant chaque
étudiant d'un service par période, sans dépasser les capacités, puis ajustée case par case) et le carnet de stage :
référentiel de compétences par formation et niveau, actes « à observer » ou « à réaliser sous supervision » avec un
nombre visé, déclaration par l'étudiant, validation ou refus motivé par **son** encadreur, niveau d'acquisition
historisé (ajout seul). **Encadreur hospitalier** : compte externe avec le rôle Enseignant (portée « policy ») rattaché
à sa fiche d'encadreur ; il ne voit que ses stagiaires (404 sinon). **Aucune donnée de patient** : notes de 300
caractères au plus, pas de champ identifiant. Les référentiels fournis sont des propositions tant que la direction des
études ne les a pas validés. Désactiver l'extension retire ses permissions sans supprimer de données.

## D-91 — Paiement Mobile Money déclaré avec capture d'écran (Acceptée le 13/12/2026, demande du client)

**Contexte.** Les clés des paiements en ligne (Wave, Orange Money) ne sont pas encore disponibles (question 6), mais
les étudiants paient déjà par Mobile Money au numéro de l'établissement.

**Décision.** L'étudiant (ou son tuteur autorisé à voir les finances) déclare un paiement depuis la facture :
mode (Wave, Orange Money, Free Money), montant, date, référence de la transaction, numéro payeur et **capture
d'écran obligatoire** (PNG, JPEG, WebP ou PDF, 10 Mo, format réel vérifié, antivirus si branché, fichier chiffré).
Les consignes de chaque mode (numéro marchand, nom du compte) se règlent dans Finances › Réglages › Modes de
paiement. La déclaration est « à vérifier » : **aucun paiement n'est enregistré** tant que le service financier ne
l'a pas comparée au relevé du compte marchand (Finances › Paiements déclarés). Validée, elle devient un paiement du
canal `declared`, affecté à la facture, avec reçu numéroté et notification « paiement reçu » ; le montant peut être
corrigé d'après la capture. Refusée, elle garde son motif et l'étudiant est prévenu
(`finance.payment_declaration_rejected`). **Garde-fous** : le total déclaré en attente ne dépasse jamais le reste dû ;
une référence de transaction ne sert qu'une fois par mode (index unique partiel, et contrôle des paiements déjà
encaissés) ; une déclaration n'est traitée qu'une fois (verrou de ligne) ; rien n'est supprimé. **Permissions
existantes** : déclarer = `finance.payment.pay_online` (étudiant, tuteur), vérifier = `finance.payment.create`.
Quand les clés Wave arriveront, le paiement en ligne (D-67) s'ajoutera à côté, sans retirer la déclaration.

## D-92 — Bandeau d'annonces du site public géré dans EDUCORE (Acceptée le 13/12/2026, demande du client)

**Contexte.** Les annonces qui défilent en haut du site public d'IUP-Santé étaient écrites dans le code du site
(`site/content`) : impossible de les changer sans développeur, et contraire à la règle « aucune donnée codée en dur
dans l'UI » (CLAUDE.md §5.3). Le client a signalé que « les annonces ne marchent pas ».

**Décision.** Table `site_announcements` (texte de 160 caractères au plus, lien facultatif, période facultative,
ordre, active ou en pause), gérée dans Communication › Bandeau du site par la permission `communication.site.manage`
(Directeur général et scolarité). Le site lit `GET /api/v1/public/site/:slug/announcements` sans session : seulement
le texte et le lien des annonces actives dans leur période (date de Dakar), dans l'ordre ; module Communication
désactivé → bandeau vide (les annonces sont conservées). Liens permis : chemin du site, `https://`, `tel:`,
`mailto:` (jamais `javascript:`). Ce ne sont pas des données officielles : la suppression est permise et tracée dans
le journal d'audit. La migration reprend les cinq annonces du code pour l'établissement `iup-sante`.

**Distinct des annonces internes** (module 16, D-69) : celles-ci vont aux utilisateurs connectés (notification,
e-mail, SMS) et ne sont jamais publiées sur le site.

## D-93 — Ressources humaines : congés en jours ouvrés, rémunérations sans calcul de paie (Acceptée le 13/12/2026)

**Contexte.** Le module 23 (extensions) prévoit un bloc RH : personnel, contrats, congés, éléments de paie. Le plan
validé le 13/12/2026 fixe : un rôle sensible « Responsable RH », des congés comptés en jours ouvrés avec une liste de
jours fériés modifiable.

**Décision.**

- Rôle `hr_manager` (sensible, MFA), ajouté aux établissements existants ; la direction garde tous les droits RH ; le
  comptable n'a que l'export des rémunérations.
- Congés en **jours ouvrés** (lundi–vendredi, hors jours fériés de l'établissement) ; droits annuels par type de
  congé, solde vérifié sous verrou ; pas de report automatique d'une année sur l'autre (à paramétrer plus tard si le
  règlement intérieur le demande).
- **Personne ne décide de sa propre demande** (403 `SELF_APPROVAL`) ; un refus est motivé ; la décision reste tracée
  même si le congé est ensuite annulé.
- **Pas de moteur de paie** : EDUCORE prépare les éléments du mois (salaire de base repris des contrats, primes,
  retenues), les clôture et les exporte. Cotisations (IPRES, CSS), impôt et bulletin légal restent dans le logiciel de
  paie ou chez le comptable. Le salaire n'est visible qu'avec `hr.payroll.manage`.
- Une fiche employé n'est jamais supprimée (statut « sorti » avec date et motif) ; contrats, absences, pièces et
  éléments de paie sont retirés par suppression logique.

## D-94 — Infrastructures : bâtiments dans l'établissement, inventaire tracé, incidents signalés par le personnel (Acceptée le 13/12/2026)

**Contexte.** Le module 23 prévoit un bloc infrastructures (PRD module 13) : bâtiments, salles, équipements,
maintenance, incidents. Les salles existent depuis le module 02, avec un champ texte « bâtiment ».

**Décision.**

- Les **bâtiments** sont gérés avec les salles dans le module 02 (mêmes permissions que les salles) ; une salle se
  rattache à un bâtiment du même campus et à un étage. Le texte « bâtiment » des salles existantes a été repris par
  la migration (un bâtiment par nom distinct) et reste rempli avec le nom du bâtiment pour les écrans existants.
- **Inventaire** numéroté par établissement (`INV-00001`, type `equipment_tag`) ; chaque mouvement (déplacement,
  attribution, état, intervention, incident) s'inscrit dans un **historique en ajout seul**. Le matériel n'est jamais
  supprimé : il est **réformé** avec une date et un motif, puis ne se modifie plus.
- **Maintenance** : une intervention corrective met le matériel en réparation ; sa clôture le remet en service ou le
  déclare hors service. Coûts en FCFA entiers.
- **Incidents** : tout le personnel (direction, études, scolarité, comptable, enseignants) peut signaler, et ne voit
  que ses propres signalements (404 sinon) ; seule la logistique (`facilities.equipment.manage`, la direction par
  défaut) traite. La clôture exige une réponse, envoyée au déclarant par une notification obligatoire ; un incident
  clos ne se rouvre pas (on en signale un nouveau). Les étudiants ne signalent pas en V1.

**Conséquences.** Pas de rôle « logistique » dédié en V1 : la direction peut donner `facilities.equipment.manage` à
un rôle personnalisé. Pas d'amortissement comptable du matériel (la valeur affichée est le prix d'achat).

## D-95 — Anciens étudiants : diplôme confirmé par la scolarité, profil volontaire, annuaire réciproque (Acceptée le 13/12/2026)

**Contexte.** Le module 23 prévoit le suivi des anciens étudiants (PRD module 23) : registre des diplômés, profil
professionnel, annuaire, offres d'emploi et statistiques d'insertion. Ces données sont personnelles (loi n° 2008-12)
et le diplôme dépend des délibérations (module 08) et du dossier étudiant (module 03).

**Décision.**

- La liste **« à diplômer »** est calculée par requête, sans file d'attente : admis de la dernière délibération
  annuelle publiée au niveau le plus élevé d'une formation (rattrapage prioritaire), plus les dossiers déjà passés
  « diplômé » à la main. Pas de consommation d'événement (le changement de statut étudiant n'est qu'une action
  d'audit) : la liste est toujours à jour et rien ne se perd si un traitement échoue.
- La **scolarité confirme** (`alumni.graduate.manage`) : le dossier passe « diplômé » par le service public du module
  étudiants (transitions autorisées, inscriptions en cours closes, audit) et la fiche d'ancien est créée dans la même
  transaction. Un dossier suspendu, exclu ou abandonné reste bloqué.
- **Promotions d'avant EDUCORE** : import Excel ou CSV ; ces anciens n'ont pas de compte en V1. Seules les fiches
  importées peuvent être supprimées ; les autres se corrigent.
- **Profil déclaratif et volontaire** : rien n'est enregistré sans case de consentement ; le premier consentement est
  daté ; le retrait efface situation, employeur, coordonnées professionnelles et choix (contrainte en base). Le journal
  d'audit ne contient pas les données professionnelles.
- **Annuaire réciproque** : un ancien ne le consulte que s'il y figure lui-même ; l'établissement (statistiques ou
  diplômés) le consulte toujours.
- **Statistiques** : totaux par formation et promotion, détail masqué sous 5 réponses
  (`ALUMNI_STATS_MIN_RESPONSES`).
- **Offres** publiées par l'établissement seulement (pas par les anciens ni les entreprises en V1), visibles des anciens
  de la formation visée ; la publication prévient ceux qui l'acceptent (`alumni.offer_published`, désactivable).
- **Espace anciens** dans le portail étudiant (onglet « Anciens » pour un dossier diplômé) : le diplômé garde son compte.

**Conséquences.** Pas d'invitation des anciens importés en V1 (à prévoir si le client le demande). Les données
d'insertion ne valent que par le taux de réponse, affiché à côté de chaque ligne.

## D-96 — Site public : trois langues par cookie, assistant guidé sans IA, WhatsApp par campus (Acceptée le 13/12/2026)

**Contexte.** Le client demande un site plus vivant, un bouton WhatsApp, un chatbot et le wolof.

**Décision.**

- **Langues** : français (référence), anglais et wolof, choisies par un cookie `site_lang` (un an) et non par un
  préfixe d'adresse : les adresses de iupsante.sn restent identiques. Les pages du site sont donc rendues à la demande.
  Les textes sont dans `apps/web/src/site/i18n/dict.ts` (le type du français impose toutes les clés aux autres
  langues). Sont traduits : menu, pied de page, accueil, catalogue et en-têtes des formations, frais, demande
  d'admission, assistant. Restent en français : pages longues (gouvernance, arrêtés, actualités), contenu détaillé des
  fiches (une mention l'indique) et noms officiels des diplômes. Le wolof doit être relu par un locuteur de l'institut.
- **Assistant guidé** (sans IA) : boutons de questions, réponses construites côté serveur à partir du contenu du site
  (formations, frais, diplôme requis, campus, horaires), relais vers WhatsApp. Rien n'est envoyé ni enregistré. Un
  assistant IA reste possible plus tard (clé API et budget à prévoir).
- **WhatsApp** : un numéro par campus (`SITE.campuses[].whatsapp` : Dakar 78 474 60 60, Thiès 78 768 18 18), message
  déjà écrit dans la langue du visiteur.

**Conséquences.** Les erreurs renvoyées par l'API au formulaire d'admission restent en français.

## D-97 — Site public : refonte selon le prototype du client, données publiées uniquement (Acceptée le 13/12/2026, demande du client)

**Contexte.** Le client juge le site trop plat et fournit une maquette puis un prototype HTML (blanc dominant, violet
#710B83 / #4C075D, vert #36A900, polices DM Sans et Manrope).

**Décision.**

- Le site public suit le prototype : fond blanc, photos découpées en biais avec bande verte, cartes bordées. Les
  polices Manrope et DM Sans remplacent Poppins et Roboto **sur le site public seulement** (les variables CSS gardent
  leur nom) ; l'application EDUCORE reste en Calibri / Carlito (D-17).
- Un seul en-tête (`SiteHero`) pour toutes les pages intérieures ; une seule carte de formation (`FormationTile`)
  pour l'accueil et les fiches.
- Aucune donnée inventée : chiffres, frais, adresses et textes viennent du contenu repris de iupsante.sn ; les
  rubriques vides (Recherche, Publication, Formations continues) l'indiquent ; le bandeau d'admission ne dit pas que
  les admissions sont ouvertes.

**Conséquences.** Les captures de vérification ne sont pas versionnées. Pages légales absentes tant que le client ne
fournit pas leur texte.

## D-98 — Site public : retour au design d'iupsante.sn (Acceptée le 13/12/2026, demande du client)

**Contexte.** Après la refonte D-97, le client demande de garder son site d'origine (iupsante.sn) comme version
principale et de l'améliorer à partir de là.

**Décision.**

- Le site public reprend le design d'iupsante.sn (version du 12/12/2026 : accueil, en-tête et méga-menus, pied de
  page, polices Poppins et Roboto, pages intérieures à bannière), avec ses textes d'origine. D-97 est remplacée.
- On garde les ajouts utiles : bandeau d'annonces géré dans EDUCORE (D-92), assistant guidé et boutons WhatsApp
  par campus (D-96), vidéos de la chaîne YouTube (en bas des Actualités et page Vidéos), brochures PDF et fiches
  alignées sur les brochures, demande d'admission en ligne.
- Le site est en français seulement : le sélecteur de langue n'est plus affiché ; les dictionnaires restent pour
  l'assistant.

**Conséquences.** Les composants de la refonte D-97 sont retirés du code (ils restent dans l'historique git).

## D-99 — Carte d'étudiant A6 sur le modèle de l'établissement (Acceptée le 14/12/2026, demande du client)

**Contexte.** IUP-Santé a fourni sa carte d'étudiant (PDF de 2 pages, A6 portrait, 105 × 148 mm) : au recto, la
photo, le campus, l'année académique, le matricule et un encadré « Informations » ; au verso, la grille des
paiements (droits d'inscription, mensualités 1 à 11, tenues, reprographies, stage), tamponnée à la main. La carte
CR80 d'EDUCORE (D-32) ne lui ressemblait pas.

**Décision.**

- La carte devient un modèle « page entière » au format A6 : une carte = deux pages (recto, verso), à imprimer en
  recto verso. Les cartes d'une classe sortent dans un seul PDF (plus de planche A4 de 10 cartes CR80).
- L'établissement dépose dans Paramètres le recto et le verso vierges de sa carte (« fonds de carte », images
  servies par l'API). EDUCORE écrit les valeurs sur les pointillés du recto, à des positions en millimètres
  inscrites dans le texte du modèle (modifiable, D-30) ; le verso est imprimé tel quel. Le rendu reste ainsi
  identique au modèle de l'école, quelle que soit l'école.
- Sans fond déposé, EDUCORE dessine la même disposition aux couleurs de l'établissement.
- Pas de QR imprimé sur le modèle d'IUP-Santé (il n'en a pas) : chaque carte reste émise au registre, numérotée et
  vérifiable.

**Conséquences.** Deux colonnes `card_front_file_id` et `card_back_file_id` dans `institutions` ; format de page
`A6` dans le moteur de documents ; nouvelles variables de modèle (jour, mois et année de naissance en chiffres,
années de début et de fin, fonds de carte, photo).

## D-100 — Import d'une promotion passée : notes enregistrées par la direction, sans événements (Acceptée le 15/12/2026, demande du client)

**Contexte.** IUP-Santé veut reprendre ses promotions passées depuis son classeur Excel (un onglet par semestre) pour
produire relevés, attestations et diplômes avec EDUCORE (docs/modules/24-import-promotions.md). Le circuit normal ne
le permet pas : la saisie des notes est réservée à l'enseignant affecté (D-51), les examens ne se créent que sur
l'année active, et une inscription déclenche facture et notifications.

**Décision.**

- L'import passe par des services dédiés des modules concernés (`GradesHistoryService`, `StudentsHistoryService`),
  appelés par le module délibérations ; il est réservé à la permission `deliberations.history.import` (DG, DE).
- Les notes du fichier sont enregistrées directement **validées et verrouillées**, sans passer par l'enseignant
  (exception à D-51, limitée à l'historique) ; tout est tracé dans `audit_logs` (`grades.assessment.imported`,
  `students.student.created` avec `source: history_import`).
- Aucun événement métier n'est publié pour ces inscriptions et ces notes : ni facture, ni relance, ni notification.
- Les étudiants gardent le matricule du fichier (la numérotation de l'établissement n'est pas consommée).
- Les résultats ne sont **pas** repris du fichier : EDUCORE les recalcule avec la règle de la formation et les fait
  valider en délibération ; les colonnes de résultats du fichier servent seulement de contrôle à l'analyse.
- Tous les étudiants du fichier sont importés, redoublants compris (décision du client du 14/12/2026).

**Conséquences.** Une correction ultérieure d'une note importée suit le circuit normal de correction tracée. Une
année académique close ne peut pas recevoir d'import.

## D-101 — Diplômes et export des promotions au format de l'établissement (Acceptée le 15/12/2026, demande du client)

**Contexte.** IUP-Santé tient chaque promotion dans un classeur Excel (onglets S1 à S6, attestations, diplômes) et
veut obtenir de EDUCORE le même classeur, ainsi que les diplômes numérotés comme dans ce fichier.

**Décision.**

- Le diplôme est un document officiel du registre (`deliberations.diploma`, A4 paysage, modifiable), délivré depuis
  la délibération annuelle validée du dernier niveau de la formation, aux admis, classés par moyenne de cursus ; son
  numéro est propre (préfixe + rang, ex. `…_D001`) et le lien est gardé sur le résultat (`diploma_document_id`).
- L'export d'une promotion lit uniquement les résultats validés (rien n'est recalculé) ; sa disposition (onglets,
  en-têtes, titres, lignes d'identité) est un **format réglé par l'établissement** (`deliberation_settings.promotion_export`),
  jamais codé pour une école. Le format proposé par défaut reprend le classeur d'IUP-Santé.

**Conséquences.** Une autre école règle ses propres en-têtes sans développement. Émettre un diplôme ne change pas le
statut de l'étudiant : la scolarité le confirme diplômé (module 23c).

## D-102 — Intitulés et codes des UE d'une formation corrigés par fichier, toutes années (Acceptée le 15/12/2026, demande du client)

**Contexte.** Le classeur de promotion d'IUP-Santé ne contient que les codes : l'import (D-100) a créé des UE nommées
« UE 111 » au code « 111 » (lu dans l'en-tête « UE111M ») et des matières nommées par leur code. Les relevés affichaient
donc « UE 1 : UE 111 (111) » au lieu de « UE 1 : Connaissances de base… (SIO111) ».

**Décision.**

- Formation › maquette › « Intitulés » : un fichier Excel liste chaque code de la formation une fois (toutes années),
  avec une colonne « Intitulé » à compléter et, pour une UE qui n'a qu'un numéro, une colonne « Nouveau code »
  proposée à partir du préfixe commun de ses matières (SIO1111, SIO1112 → SIO111). Le dépôt du fichier montre un
  aperçu, puis enregistre (`POST /programs/:id/labels`, permission `academics.curriculum.manage`, audit
  `academics.curriculum.labels_imported`).
- Sont renommés : les UE et lignes de maquette de **toutes les années** de la formation, y compris les années
  clôturées (seuls l'intitulé et le code d'UE changent : aucune note, aucun coefficient, aucun calcul), et les fiches
  du catalogue qui ne portaient encore que leur code. Un code d'UE reste unique par maquette (sinon `CODE_TAKEN`).
- L'événement `academics.labels_renamed` fait corriger par le module 13 la structure figée des délibérations
  (intitulés, codes d'UE) et les codes d'UE recopiés dans les résultats (report des UE acquises).
- L'import d'une promotion donne désormais directement le code complet de l'UE (même règle du préfixe commun).

**Conséquences.** Les documents déjà émis ne changent pas (registre figé) : il faut les révoquer puis les émettre à
nouveau. Une promotion importée avant cette décision doit recevoir ses nouveaux codes d'UE avant d'être réimportée,
sinon ses UE seraient créées une seconde fois sous le nouveau code.

## D-103 — « Refaire » les relevés, attestations et diplômes avec le même numéro (Acceptée le 15/12/2026, demande du client)

**Contexte.** Les documents émis sont figés au registre (numéro, empreinte, QR). IUP-Santé a émis des relevés et des
attestations avant d'avoir déposé la signature et le cachet, et avant la correction des intitulés (D-102). Il fallait
les remplacer, mais un document révoqué gardait son numéro pour toujours (index unique sur `institution_id, number`) :
une attestation refaite aurait reçu un autre numéro que celui du registre officiel de l'établissement
(AA2425LSIO-I_A001…). Le directeur des études, qui émet ces documents, ne pouvait pas non plus les révoquer.

**Décision.**

- Un numéro n'est réservé que par un document **valide** : l'index unique devient partiel
  (`generated_documents_number_valid_unique … WHERE revoked_at IS NULL`). Le document révoqué reste au registre avec
  son numéro et son motif ; la page de vérification de son QR indique qu'il est révoqué.
- Relevés, attestations et diplômes d'une délibération : bouton « Refaire » (Délibérations › Relevés et diplômes),
  `POST /deliberations/:id/documents-revoke { kind: bulletin | attestation | diploma, reason }`, permission
  `documents.document.revoke`. Tous les documents valides de ce type sont révoqués avec le motif ; le lien du résultat
  vers l'ancien document est gardé.
- À la prochaine impression, chaque document refait reprend le numéro de celui qu'il remplace, s'il est resté libre
  (sinon numéro habituel). La liste des attestations et diplômes affiche ce numéro « à refaire ».
- `documents.document.revoke` est aussi accordé au directeur des études (migration `20261231140000`).

**Conséquences.** Deux lignes du registre peuvent porter le même numéro, une seule valide. Rien n'est effacé :
suppression impossible, conformément aux règles d'historique (CLAUDE.md §5.6). La réouverture d'une délibération
garde son comportement (documents révoqués, liens effacés, nouveaux numéros).

## D-104 — Renommage des UE recopié dans les délibérations validées (Acceptée le 16/12/2026, correctif de D-102)

**Contexte.** Le renommage par fichier (D-102) recopie les intitulés dans la structure figée des délibérations et les
nouveaux codes d'UE dans le détail de chaque résultat (`details.unitCodes`, report des UE acquises). Sur une
délibération validée, le verrou des résultats (`educore_deliberation_result_guard`) refusait cette seconde mise à
jour : la recopie, faite en une seule transaction, était annulée en entier, réessayée dix fois puis abandonnée. Chez
IUP-Santé (16/12/2026), les relevés refaits (D-103) portaient donc encore les codes au lieu des intitulés.

**Décision.** Dans la transaction de renommage seulement (`set_config('educore.deliberation_relabel', 'on', true)`),
le déclencheur ignore la clé `unitCodes` de `details` ; toute autre modification d'un résultat verrouillé (notes,
moyennes, décisions, reste du détail) reste refusée (migration `20261231150000`). Les codes sont recopiés dans tous les résultats
de l'établissement en une seule requête : une mise à jour par résultat dépassait le délai de 5 s de la transaction
en production ; la transaction d'un abonné aux événements a désormais 50 s (sous la réservation de 60 s). Test d'intégration : promotion
importée, délibérations validées, renommage par fichier, relevé refait.

**Conséquences.** L'événement bloqué en production doit être relancé une fois (remise à zéro de `attempts` et
`next_attempt_at`) ; les relevés déjà refaits avec les codes sont à refaire une seconde fois.

## D-105 — Ouverture de l'espace étudiant depuis la fiche de l'étudiant (Acceptée le 16/12/2026, demande du client)

**Contexte.** Le portail étudiant (module 17) s'ouvre quand un compte est relié au dossier (`students.user_id`). Seuls
le seed et la conversion d'une candidature reliaient un compte : saisir une adresse e-mail dans le dossier ne créait
rien, et un étudiant importé ou saisi à la main ne pouvait pas se connecter (constaté par le client le 16/12/2026).

**Décision.**

- Fiche de l'étudiant › « Ouvrir l'espace étudiant » (`POST /students/:id/account`, permission
  `students.student.update`, dossier visible) avec l'adresse de connexion (adresse du dossier proposée, enregistrée
  dans le dossier s'il n'en avait pas).
- Adresse d'un compte déjà membre actif de l'établissement : compte relié tout de suite, rôle Étudiant ajouté, avis
  par e-mail. Sinon : invitation par e-mail (rôle Étudiant, 7 jours) portant le dossier (`invitations.student_id`,
  migration `20261231160000`) ; le compte créé ou existant est relié au dossier quand l'invitation est acceptée, dans
  la même transaction. Une seule invitation ouverte par dossier : renvoyer révoque la précédente.
- Un dossier n'a qu'un compte et un compte n'est l'étudiant que d'un seul dossier de l'établissement (409).
- Le contrôle anti-escalade des invitations ne s'applique pas à ce rôle Étudiant : la route a vérifié la permission de
  modifier le dossier et le rôle ne donne accès qu'aux données de l'étudiant lui-même.
- « Retirer l'accès » (`DELETE /students/:id/account`) détache le compte et lui retire le rôle Étudiant ; le compte et
  le dossier sont conservés. L'adresse du compte n'est montrée qu'à qui peut modifier le dossier.
- La liaison est faite par le socle (`InvitationService`), qui porte déjà les invitations et les rôles attribués.
- **Envoi groupé** (liste des étudiants › « Ouvrir les espaces étudiants ») : bilan de la liste filtrée
  (`GET /students/accounts/preview`, 3 000 dossiers au plus : à inviter, invitation en attente, sans adresse valable,
  déjà ouverts ; dossiers abandonnés, exclus ou transférés ignorés), puis envoi par lots de 10 enchaînés par l'écran
  (`POST /students/accounts`, 20 au plus), avec l'avancement et la liste des échecs. Une requête par lot évite
  qu'un envoi de plusieurs centaines d'e-mails dépasse le délai d'une requête HTTP. Ouverture automatique à
  l'inscription écartée : l'établissement choisit le moment (imports d'anciennes promotions).

**Conséquences.** La connexion par code e-mail (D-84) et l'invitation exigent un SMTP fonctionnel en production.
Les tuteurs (portail parent) n'ont pas encore d'équivalent : à faire sur le même modèle.

## D-106 — Relevé et attestation de réussite demandés depuis l'espace étudiant ; avis de document émis (Acceptée le 16/12/2026, demande du client)

**Contexte.** L'étudiant ne pouvait demander qu'un certificat de scolarité, une attestation d'inscription ou sa carte.
Les relevés, attestations de réussite et diplômes, émis depuis les délibérations (module 13), arrivaient dans son
espace sans qu'il en soit prévenu.

**Décision.**

- « Relevé de notes » et « Attestation de réussite » s'ajoutent aux documents demandables
  (`REQUESTABLE_DOCUMENT_KEYS`). Ces documents dépendent d'une délibération : la scolarité délivre la demande en
  choisissant un document **déjà émis** de l'étudiant (relevé : modèles `deliberations.transcript_*` ; attestation :
  `deliberations.attestation`), non révoqué ; s'il n'y en a pas, elle l'imprime d'abord depuis les délibérations.
  Le même document peut répondre à plusieurs demandes (index unique de `document_requests.document_id` remplacé par
  un index simple, migration `20261231170000`).
- Événement `documents.issued` publié par `DocumentsService.issue` quand l'appelant le demande (`notifyHolder`) :
  relevé, attestation et diplôme émis par l'établissement, pas quand l'étudiant télécharge lui-même son relevé.
  Notification « Document officiel émis » (application et e-mail par défaut, modèle modifiable) vers la rubrique
  Documents de l'espace étudiant ; jamais aux tuteurs (`student_only`).

**Conséquences.** Imprimer les relevés d'une classe prévient chaque étudiant de la classe ; « Refaire » (D-103) les
prévient de nouveau.

## D-107 — Exercices à rendre (Acceptée le 16/12/2026, demande du client)

**Contexte.** Les enseignants publiaient des supports de cours (D-77) ; le client veut aussi des exercices que les
étudiants rendent dans leur espace (choix « recevoir et rendre » du 16/12/2026).

**Décision.**

- Un support peut être un exercice (`course_materials.kind = exercise`) avec une date limite facultative (`due_at`,
  refusée pour un simple support). La publication émet `academics.material_published` : notification « Nouveau
  support ou exercice » aux étudiants de la classe (pas aux tuteurs), lien vers la rubrique Cours.
- Table `material_submissions` (RLS, `TENANT_MODELS`) : un rendu par étudiant et par exercice
  (`POST /course-materials/:id/submission`, fichier PDF, image ou Office de 25 Mo au plus, message facultatif).
  Seul l'étudiant inscrit dans la classe rend (pas un tuteur). Il remplace son rendu jusqu'à la date limite ;
  après, un premier rendu est accepté et marqué « en retard », un remplacement est refusé ; un rendu commenté n'est
  plus remplaçable.
- L'enseignant affecté à la classe et à la matière, ou la direction (`academics.material.publish` complet), voit la
  liste de la classe (rendu ou non, en retard), télécharge les rendus et les commente
  (`academics.submission_reviewed` : l'étudiant est prévenu). Aucune note n'est attribuée ici : la notation reste
  dans le module Notes.
- Aucune nouvelle permission : rendre relève de `academics.material.read`, gérer les rendus de
  `academics.material.publish`, la portée étant vérifiée par le service.

**Conséquences.** Les rendus sont conservés même si l'étudiant change de classe (ils restent visibles dans la liste).

## D-108 — Réclamations des étudiants sur leurs notes (Acceptée le 17/12/2026, demande du client)

**Contexte.** Le client veut que l'étudiant puisse contester une note depuis son espace (circuit choisi le
16/12/2026 : « l'enseignant puis la direction »).

**Décision.**

- Table `grade_claims` (RLS, `TENANT_MODELS`) : une réclamation porte sur une note validée et verrouillée de
  l'étudiant lui-même (`POST /grade-claims`, motif obligatoire). Une seule réclamation en attente par note (index
  unique partiel) ; après une réponse, l'étudiant peut réclamer de nouveau. Un tuteur ou un membre du personnel ne
  réclame pas à la place de l'étudiant.
- L'enseignant affecté à la matière (ou responsable de l'UE) est prévenu (`grades.claim_submitted` ; à défaut
  d'enseignant rattaché, la direction des études) et répond (`POST /grade-claims/:id/respond`) : non fondée, la note
  reste ; fondée, il indique la note corrigée et une demande de correction (D-12 du module Notes) est créée et liée ;
  la note ne change qu'à l'approbation de la direction (onglet Corrections). L'étudiant est prévenu de la réponse
  (`grades.claim_answered`).
- Aucune nouvelle permission : réclamer et lire relèvent de `grades.grade.read` (portée : ses propres notes),
  répondre de `grades.correction.request` (enseignant de la matière ou direction).

**Conséquences.** Écrans : bouton « Réclamer » sur chaque note validée de l'étudiant avec l'état et la réponse,
onglet Notes › Réclamations du back-office et page Réclamations du portail enseignant.

## D-109 — Congés : partie des Ressources humaines, désactivable seule (Acceptée le 17/12/2026, demande du client)

**Contexte.** L'école veut fermer les congés en gardant le personnel et les rémunérations. Le rôle du directeur
général étant verrouillé, retirer les permissions rôle par rôle ne suffisait pas.

**Décision.**

- Module `hr_leave` (« Congés ») dans le registre, avec le préfixe `hr.leave` : le préfixe le plus précis décide du
  module d'une permission. Il s'active et se désactive dans Établissement › Modules, sans permission nouvelle ni
  migration (le registre est recopié au démarrage de l'API).
- Attribut `partOf` : une partie suit toujours son module. Elle est fermée avec lui, comprise dans les offres qui le
  contiennent, et n'apparaît pas dans la console du Super Admin (offres, maintenance).
- Congés fermés : « Congés du personnel » et « Mes congés » disparaissent, ainsi que la carte Congés de la fiche
  employé, les types de congé et les jours fériés (ils ne servent qu'au décompte). Les données sont conservées.

**Conséquences.** Les rôles existants ne changent pas. Un module absent des choix de l'établissement reste activé.

## D-110 — Filières et classes : création simplifiée et import Excel (Acceptée le 17/12/2026, demande du client)

**Contexte.** Diplôme, formation, niveau et classe se créaient un par un dans « Pédagogie › Structure académique » : le
client ne trouvait pas l'écran. Il attend 6 bulletins pour une licence et un seul pour une formation de 10 mois.

**Décision.**

- Écran unique **Scolarité › Filières et classes** (`/academique`) : filières, niveaux, classes et effectifs de
  l'année, noms modifiables sur place, désactivation (archivage existant, aucune donnée supprimée). Les réglages
  détaillés restent dans les onglets ; l'arborescence passe sur `/academique/diplomes`.
- Quatre types de départ (`PROGRAM_FORMAT_PRESETS`) : licence (3 niveaux de 2 semestres), formation de 10 mois (1
  niveau, 1 période), formation de 2 ans (2 niveaux, 1 période), master (2 niveaux de 2 semestres). Ils ne font que
  remplir `degrees` et `levels`, qui restent modifiables : le nombre de bulletins est toujours calculé depuis la base
  (`programBulletins`).
- Un diplôme actif de même famille et de même découpage est repris, sinon il est créé.
- Import Excel des filières : aperçu, puis tout ou rien dans une seule transaction. Une filière déjà enregistrée (même
  nom ou même code) est ignorée, jamais modifiée.
- Import des étudiants : classe choisie à l'écran pour les lignes sans « Code de la classe ».
- « Relevés et diplômes » range les documents par filière, avec tous les bulletins attendus et leur état. Une promotion
  se lit d'un coup : un niveau sans classe dans l'année choisie est cherché dans l'année où la même promotion l'a suivi
  (L1 en 2022-2023 → L2 en 2023-2024 → L3 en 2024-2025), d'après l'année de début lue dans le nom de l'année.
- Type d'une filière modifiable (`POST /programs/:id/format`) : la filière passe sur le diplôme du nouveau type, celui
  qu'elle partageait avec d'autres n'est pas touché. Les niveaux en trop sont retirés (soft delete) avec leurs classes
  vides. Refus (409) si la filière a des maquettes ou si un niveau retiré a des inscriptions, des candidatures, une
  campagne d'admission, des frais ou des cours.

**Conséquences.** Aucune table ni permission nouvelle : `academics.structure.manage` pour créer et importer,
`students.student.read` (avec sa portée) pour les effectifs.

# Modèle de données d'EDUCORE

> Version 0.1 — 10 décembre 2026 — module 00, partie A.
> Source : PRD §7, complétée par les prompts des modules 01 à 23. Le schéma Prisma détaillé est écrit module par module, et chaque module complète ce document.

## 1. Conventions (CLAUDE.md §6)

| Élément      | Règle                                                                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tables       | `snake_case` au pluriel (`student_enrollments`) ; modèles Prisma en `PascalCase` avec `@@map`                                                                                    |
| Clé primaire | `id uuid DEFAULT gen_random_uuid()`                                                                                                                                              |
| Tenant       | `institution_id uuid NOT NULL` + index, sur **toute** table marquée **T** ci-dessous ; RLS activée                                                                               |
| Traçabilité  | `created_at`, `updated_at` (timestamptz), `created_by_id`, `updated_by_id` (si pertinent)                                                                                        |
| Archivage    | `deleted_at` (soft delete) sur les entités marquées **S**                                                                                                                        |
| Argent       | `bigint` (FCFA entiers). **Jamais** `float` ni `numeric` à décimales                                                                                                             |
| Notes        | `numeric(7,3)` (`Decimal` Prisma)                                                                                                                                                |
| Dates        | `timestamptz` (UTC) pour les instants ; `date` pour les dates civiles                                                                                                            |
| Suppression  | `ON DELETE RESTRICT` par défaut ; `CASCADE` seulement pour les lignes purement techniques (jetons, sessions) ; **jamais** sur les données financières ou académiques officielles |
| Unicité      | Toujours préfixée par `institution_id`, par exemple `UNIQUE (institution_id, matricule)`                                                                                         |
| Recherche    | Index `pg_trgm` sur les noms, matricules et e-mails des grandes tables                                                                                                           |

Légende des tableaux : **T** = table tenant (RLS) · **G** = table globale (plateforme) · **S** = soft delete · **H** = historique en ajout seul (jamais modifié)

## 2. Entités par module

### Socle : plateforme, utilisateurs, sécurité (modules 01, 03, 05, 19)

| Table                       | Type | Rôle                                                                        | Relations et contraintes clés                                                                                    |
| --------------------------- | ---- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `institutions`              | G·S  | Établissement (tenant racine)                                               | `slug` unique ; statut (actif, suspendu) ; devise `XOF`, fuseau `Africa/Dakar`, langue `fr`                      |
| `users`                     | G·S  | Compte de personne, unique sur la plateforme                                | `email` unique (insensible à la casse) ; `password_hash` (argon2id) ; `mfa_secret` chiffré ; `is_platform_admin` |
| `user_institutions`         | T    | Appartenance d'un utilisateur à un établissement                            | `UNIQUE (institution_id, user_id)` ; statut (invité, actif, désactivé)                                           |
| `user_sessions`             | G    | Sessions                                                                    | `token_hash` unique ; `active_institution_id` ; expirations ; `revoked_at` ; IP et agent tronqués                |
| `invitations`               | T    | Invitations par e-mail                                                      | jeton hashé, rôle et portée proposés, expiration                                                                 |
| `password_reset_tokens`     | G    | Mot de passe oublié                                                         | jeton hashé, à usage unique, expire en 30 min                                                                    |
| `email_verification_tokens` | G    | Vérification d'e-mail                                                       | jeton hashé                                                                                                      |
| `mfa_recovery_codes`        | G    | Codes de secours MFA                                                        | hashés, à usage unique                                                                                           |
| `login_attempts`            | G·H  | Verrouillage progressif                                                     | e-mail ou IP, horodatage, succès                                                                                 |
| `permissions`               | G    | Catalogue (synchronisé depuis `packages/permissions`)                       | `code` unique (`finance.invoice.create`)                                                                         |
| `roles`                     | T    | Rôles par défaut (copiés à la création de l'établissement) et personnalisés | `is_system` (non supprimable) ; `is_sensitive` (MFA obligatoire)                                                 |
| `role_permissions`          | T    | Permissions d'un rôle                                                       | `UNIQUE (role_id, permission_id)`                                                                                |
| `user_roles`                | T    | Rôle attribué avec une **portée**                                           | `scope_type` (institution, campus, department, class) + `scope_id`                                               |
| `exceptional_access_grants` | T·H  | Accès exceptionnel du Super Admin (PRD §3.1)                                | motif, début et fin, approbateur, journal                                                                        |
| `audit_logs`                | T·H  | Opérations sensibles                                                        | acteur, action, entité, id, `before`/`after` (jsonb), IP, horodatage                                             |
| `activity_logs`             | T·H  | Activité courante (connexions, consultations)                               | conservation limitée et paramétrable                                                                             |
| `domain_events`             | T    | Outbox des événements métier (DECISIONS D-09)                               | type, charge utile, statut de publication                                                                        |
| `system_settings`           | T    | Paramètres par établissement                                                | `UNIQUE (institution_id, key)`                                                                                   |
| `files`                     | T·S  | Métadonnées des fichiers S3                                                 | clé S3, type MIME vérifié, taille, hash, propriétaire                                                            |
| `modules`                   | G    | Registre des modules (PRD §6.4)                                             | code, nom, version, statut                                                                                       |
| `module_dependencies`       | G    | Dépendances entre modules                                                   | ex. `deliberations` → `grades`                                                                                   |
| `institution_modules`       | T    | Activation par établissement                                                | `UNIQUE (institution_id, module_id)` ; état ; date                                                               |
| `subscription_plans`        | G    | Offres Starter, Pro, Enterprise                                             | modules inclus, limites (jsonb)                                                                                  |
| `subscriptions`             | T    | Abonnement d'un établissement                                               | période, statut                                                                                                  |
| `subscription_payments`     | T    | Paiements d'abonnement                                                      | montant `bigint`                                                                                                 |

### Établissement et organisation (module 02)

| Table                     | Type | Rôle                                                                  | Relations et contraintes clés                                                                                                                                 |
| ------------------------- | ---- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `campuses`                | T·S  | Campus                                                                | → institution                                                                                                                                                 |
| `departments`             | T·S  | Départements                                                          | → campus                                                                                                                                                      |
| `rooms`                   | T·S  | Salles, amphis, labos                                                 | → campus ; capacité ; type                                                                                                                                    |
| `academic_years`          | T    | Années académiques                                                    | dates sans chevauchement (contrainte d'exclusion) ; une seule `is_current` par établissement (index unique partiel) ; statut (préparation, ouverte, clôturée) |
| `academic_periods`        | T    | Semestres, trimestres, périodes d'inscription, d'examens, de vacances | incluses dans leur année (`CHECK` + service)                                                                                                                  |
| `institution_signatories` | T·S  | Signataires et cachets pour les documents                             | image de signature (fichier)                                                                                                                                  |
| `numbering_sequences`     | T    | Matricules, factures, reçus, documents                                | `UNIQUE (institution_id, type, period_key)` ; compteur incrémenté par `UPDATE … RETURNING`                                                                    |

Note : le PRD §7 cite `classrooms` et `rooms`. On garde une seule table, `rooms`, pour les salles physiques, et `classes` pour les groupes d'étudiants (pédagogie), afin d'éviter l'ambiguïté.

### Structure académique (module 04)

Migration `20261211150000_structure_academique` (D-20 à D-23). Toutes les tables ont la RLS `tenant_isolation`.

| Table                 | Type | Rôle                                                    | Relations et contraintes clés                                                                                                                            |
| --------------------- | ---- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `degrees`             | T·S  | Diplômes (BTS, Licence, Master, certificat…)            | système `lmd` / `classic` / `modular` ; découpage `period_kind` (semestre, trimestre, année, module) × `periods_per_level` ; code unique (casse ignorée) |
| `programs`            | T·S  | Formations                                              | → degree, (→ department) ; type (universitaire, pro, continue, alternance…) ; archivage                                                                  |
| `specializations`     | T·S  | Spécialités                                             | → program ; archivage                                                                                                                                    |
| `levels`              | T·S  | Niveaux (L1, 1re année…)                                | → program ; `UNIQUE (program_id, rank)` ; suppression refusée s'il est utilisé                                                                           |
| `subjects`            | T·S  | Catalogue des matières (éléments constitutifs)          | code unique ; types de cours ; volume, coefficient et crédits **par défaut**                                                                             |
| `curricula`           | T·S  | Maquette d'une formation (et spécialité) pour une année | `UNIQUE (program_id, academic_year_id, COALESCE(specialization_id))` ; `copied_from_id` ; lecture seule si l'année est clôturée                          |
| `teaching_units`      | T·S  | UE d'une maquette                                       | → curriculum, → level ; `period_index` (1…n du niveau, D-22) ; crédits, coefficient `Decimal(5,2)`                                                       |
| `curriculum_subjects` | T·S  | Matière dans une UE                                     | → teaching_unit, → subject ; **copie figée** du code, de l'intitulé, du coefficient, des crédits et des heures CM/TD/TP/autres (D-21)                    |
| `classes`             | T·S  | Classes (groupes d'une année)                           | → academic_year, → program, → level, (→ specialization, → campus) ; cohérence niveau/spécialité vérifiée ; capacité                                      |
| `grading_rules`       | T    | Règles de calcul versionnées (JSON validé par Zod)      | portée établissement / diplôme / formation, année facultative ; une version en vigueur par portée ; **ni UPDATE ni DELETE** (triggers, D-23)             |

### Admissions (module 06)

Migration `20261212090000_admissions` (D-24, D-25). Toutes les tables ont la RLS `tenant_isolation`.

| Table                         | Type | Rôle                               | Relations et contraintes clés                                                                                                                 |
| ----------------------------- | ---- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `domain_events`               | T    | Outbox des événements métier       | écrit dans la transaction métier ; réservé par `educore_claim_domain_events` (`SKIP LOCKED`) ; tentatives et délai croissant                  |
| `domain_event_deliveries`     | T·H  | Abonnés ayant traité un événement  | `UNIQUE (event_id, consumer)` ; ajout seul (trigger)                                                                                          |
| `admission_campaigns`         | T·S  | Campagnes                          | → academic_year ; dates (jours) ; frais `bigint` FCFA ; grille d'évaluation JSON ; statut brouillon / publiée / clôturée / archivée           |
| `admission_campaign_programs` | T    | Formations ouvertes d'une campagne | `UNIQUE (campaign_id, program_id)` ; (→ level d'entrée) ; places                                                                              |
| `required_documents`          | T·S  | Pièces exigées                     | (→ program, nul = toutes) ; formats ; taille max ; code unique par formation (casse ignorée)                                                  |
| `applications`                | T·S  | Candidatures                       | → campaign, → users (candidat) ; 10 statuts (PRD §2.3) ; numéro unique ; un seul dossier actif par candidat et campagne ; `student_id` unique |
| `application_status_history`  | T·H  | Transitions de statut              | auteur, motif, visible du candidat ou note interne ; ajout seul (trigger)                                                                     |
| `application_documents`       | T·S  | Pièces déposées                    | → required_document, → files ; statut à vérifier / conforme / à remplacer ; une pièce remplacée reste (retirée)                               |
| `application_reviews`         | T    | Évaluations de la commission       | `UNIQUE (application_id, reviewer_user_id)` ; notes par critère, total `Decimal` ; jamais visibles du candidat                                |
| `admission_decisions`         | T·H  | Décisions proposées puis validées  | une décision en cours par dossier (index partiel `superseded_at IS NULL`) ; proposant, validateur                                             |

### Étudiants (module 07)

Migration `20261212140000_students` (D-28). Toutes les tables ont la RLS `tenant_isolation`.

| Table                    | Type | Rôle                                              | Relations et contraintes clés                                                                                                                                                                                                                                                        |
| ------------------------ | ---- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `students`               | T·S  | Dossier unique par établissement (PRD §8 règle 1) | `UNIQUE (institution_id, matricule)` ; (→ user) unique ; (→ application) unique ; 7 statuts ; index nom + prénom + naissance pour les doublons ; CHECK sexe F/M                                                                                                                      |
| `guardians`              | T·S  | Parents et tuteurs                                | (→ user, portail parent au module 17)                                                                                                                                                                                                                                                |
| `student_guardians`      | T    | Lien étudiant ↔ tuteur                            | `UNIQUE (student_id, guardian_id)` ; parenté ; tuteur principal ; droits résultats / assiduité / finances                                                                                                                                                                            |
| `student_enrollments`    | T    | Inscriptions (historique)                         | → academic_year, program, level, (class, nul = à affecter), (specialization), (campus) ; 7 types ; en cours / terminée / annulée ; une principale active par année (index partiel `NOT is_secondary`) ; même formation une fois par année ; `previous_id` ; CHECK motif d'annulation |
| `student_status_history` | T·H  | Statuts (actif, suspendu, diplômé…)               | ancien / nouveau statut, motif, auteur ; ajout seul (trigger)                                                                                                                                                                                                                        |
| `student_documents`      | T·S  | Pièces du dossier                                 | → files ; à vérifier / validée / refusée ; origine (dépôt ou admission)                                                                                                                                                                                                              |

Les transferts et changements de filière sont des types d'inscription liés par `previous_id` : pas de table
`student_transfers` (D-28).

### Documents (module 08)

| Table                 | Type | Rôle                                  | Relations et contraintes clés                                                                                                                                                                                                     |
| --------------------- | ---- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `document_templates`  | T    | Personnalisation d'un modèle (D-30)   | `UNIQUE (institution_id, key)` ; titre, corps HTML à variables, CSS ; `version` incrémentée ; sans ligne, le modèle par défaut du code s'applique                                                                                 |
| `generated_documents` | T·H  | Registre des documents officiels émis | numéro unique par établissement ; données figées (jsonb, sans image) ; SHA-256 du PDF ; → files ; code de vérification unique (D-31) ; validité ; révocation (motif obligatoire) ; lot ; jamais supprimé ni modifié (déclencheur) |
| `document_requests`   | T    | Demandes de documents                 | → student ; statut en attente / délivrée / refusée / annulée ; demandeur, validateur, motif ; → generated_documents (unique) ; 1 à 10 exemplaires                                                                                 |

La table `document_verifications` n'est pas créée : le code de vérification est une colonne de `generated_documents`,
et la fonction `educore_document_institution(code)` (SECURITY DEFINER) donne à la page publique l'établissement du code,
sans rien d'autre (D-31).

### Enseignants (module 09)

| Table                      | Type | Rôle                                         | Relations et contraintes clés                                                                                                |
| -------------------------- | ---- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `teachers`                 | T·S  | Profils enseignants                          | → user ; statut (permanent, vacataire)                                                                                       |
| `teacher_documents`        | T·S  | Diplômes, pièces                             | → files                                                                                                                      |
| `teacher_contracts`        | T    | Contrats                                     | taux horaire `bigint` ; dates                                                                                                |
| `teacher_availability`     | T    | Créneaux hebdomadaires de disponibilité      | jour 1–7, minutes depuis minuit (D-37)                                                                                       |
| `teacher_unavailabilities` | T·S  | Indisponibilités ponctuelles                 | horodatages ; fin > début                                                                                                    |
| `teaching_assignments`     | T    | Enseignant × matière × classe × année × type | volume prévu ; base de la policy `teacherCanAccess` ; terminée par `ended_at`, une seule en cours par combinaison            |
| `teaching_hours`           | T    | Heures réalisées et validées                 | → assignment, schedule_session (module 10) ; minutes 1–720 ; validée = verrouillée, jamais supprimée (déclencheur)           |
| `teacher_vacations`        | T    | États de vacation                            | référence unique, montant `bigint` figé, détail JSON ; payé ou annulé (motif) une seule fois ; jamais supprimé (déclencheur) |

Contrats : contrainte d'exclusion GiST contre le chevauchement des périodes d'un même enseignant ; compte utilisateur et
matricule enseignant uniques par établissement.

### Emplois du temps (module 10)

| Table               | Type | Rôle                                          | Relations et contraintes clés                                                                                                                                                              |
| ------------------- | ---- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `schedules`         | T    | Emploi du temps d'une classe pour une période | → class, academic_year, academic_period ; un par classe et par période ; archivé, jamais supprimé                                                                                          |
| `schedule_series`   | T    | Série hebdomadaire (D-38)                     | → schedule, teaching_assignment, room ; jour 1–7, heures murales, intervalle 1–4 semaines, fin facultative (`ended_at`)                                                                    |
| `schedule_sessions` | T    | Séances                                       | → schedule, series, teaching_assignment, teacher, class, room ; `starts_at`/`ends_at` ; exclusion GiST salle, enseignant, classe (hors annulées) ; statut ; jamais supprimée (déclencheur) |
| `room_bookings`     | T    | Réservations de salles                        | contrainte d'exclusion GiST : pas deux réservations qui se chevauchent sur une même salle ; annulée avec motif                                                                             |

### Présences (module 11)

| Table                    | Type | Rôle                                  | Relations et contraintes clés                                                                      |
| ------------------------ | ---- | ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `attendance_settings`    | T    | Réglages (verrouillage, retard QR)    | une ligne par établissement                                                                        |
| `attendance_sessions`    | T    | Appel d'une séance                    | → schedule_session (unique), class, subject, teacher ; `locks_at` ; secret QR ; jamais supprimé    |
| `attendance_records`     | T    | Présent, absent, retard, excusé       | `UNIQUE (attendance_session_id, student_id)` ; minutes 1–600 si retard ; méthode ; jamais supprimé |
| `attendance_corrections` | T·H  | Corrections tracées                   | ancienne et nouvelle valeur, auteur, motif ; ajout seul (déclencheur)                              |
| `attendance_qr_scans`    | T    | Pointages QR                          | `UNIQUE (attendance_session_id, student_id)` ; fenêtre du jeton                                    |
| `absence_justifications` | T    | Justificatifs                         | → files ; 92 jours au plus ; examen complet ; figé une fois examiné                                |
| `attendance_thresholds`  | T    | Seuils d'alerte (défaut, par filière) | un par filière (`COALESCE(program_id)` unique) ; valeurs positives                                 |
| `attendance_alerts`      | T    | Seuils atteints                       | `UNIQUE (student_id, academic_year_id, kind)` ; jamais supprimée                                   |

### Évaluations, notes, délibérations (modules 12, 13)

| Table                         | Type | Rôle                                           | Relations et contraintes clés                                                                                                    |
| ----------------------------- | ---- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `grade_scales`                | T    | Barèmes (/10, /20, /100, %, niveaux)           | numérique (`max`) ou niveaux (`levels` JSON : code, libellé, valeur sur 1 ou non compté) ; archivé, jamais supprimé              |
| `exam_sessions`               | T    | Sessions normale et rattrapage                 | → academic_year, academic_period ; dates dans l'année ; `exclude_unpaid` ; statut                                                |
| `assessments`                 | T    | Évaluations                                    | → class, subject, grade_scale, exam_session ; composante de la règle ; coefficient `numeric` ; statut ; validée ⇔ `validated_at` |
| `exam_papers`                 | T    | Épreuves d'une session                         | → assessment (unique) ; créneau `timestamptz`, salle                                                                             |
| `exam_supervisors`            | T    | Surveillants d'une épreuve                     | `UNIQUE (exam_paper_id, teacher_id)`                                                                                             |
| `exam_candidates`             | T    | Candidats d'une session                        | → student ; `UNIQUE (exam_session_id, student_id)` ; exclusion avec motif ; jamais supprimé                                      |
| `grades`                      | T    | Notes                                          | `numeric(7,3)` ou niveau ; `UNIQUE (assessment_id, student_id)` ; absent ou dispensé distinct de 0 ; verrou en base              |
| `grade_corrections`           | T·H  | Corrections de notes validées (PRD §8 règle 8) | ancienne et nouvelle note, motif, auteur, validateur ; figée une fois examinée ; jamais supprimée                                |
| `subject_averages`            | T    | Moyennes de matière calculées (cache)          | `UNIQUE (student_id, class_id, subject_id)` ; règle et version utilisées ; notes de composantes                                  |
| `unit_responsibles`           | T    | Responsable d'UE par classe (D-52)             | `UNIQUE (class_id, teaching_unit_id)`                                                                                            |
| `unit_marks`                  | T    | Notes d'UE calculées (examen, rattrapage)      | `UNIQUE (student_id, class_id, teaching_unit_id)` ; règle et version ; jamais supprimées                                         |
| `deliberation_settings`       | T    | Réglages des délibérations                     | mentions, marge des cas limites, rattrapage, appréciations, modèle de relevé                                                     |
| `deliberations`               | T·S  | Délibérations (9 étapes, D-54)                 | → class ; période ou année ; session ; une seule vivante par classe, période et session ; règle et structure figées              |
| `deliberation_jury_members`   | T    | Jury                                           | président unique, membres, secrétaire                                                                                            |
| `deliberation_results`        | T    | Résultats par étudiant                         | `UNIQUE (deliberation_id, student_id)` ; proposition et décision, mention, points de jury ; verrou en base après validation      |
| `deliberation_result_changes` | T·H  | Décisions du jury modifiées                    | avant, après, motif, auteur ; ajout seul                                                                                         |
| `deliberation_transitions`    | T·H  | Étapes franchies                               | de, vers, motif, auteur ; ajout seul                                                                                             |

### Finances (modules 14, 15)

| Table                     | Type | Rôle                                                                   | Relations et contraintes clés                                                                                                                                                                                                                                                                                                           |
| ------------------------- | ---- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `finance_settings`        | T    | Réglages financiers (une ligne)                                        | seuil de validation des remises `bigint` ; facturation automatique ; catégories d'étudiants ; délai                                                                                                                                                                                                                                     |
| `fee_types`               | T    | Types de frais                                                         | `UNIQUE (institution_id, code)` ; types usuels créés d'office (`is_system`) ; archivage                                                                                                                                                                                                                                                 |
| `fee_structures`          | T·S  | Grilles tarifaires                                                     | → année ; formation, niveau, catégorie, types d'inscription facultatifs ; active                                                                                                                                                                                                                                                        |
| `fee_items`               | T    | Lignes de grille                                                       | → type de frais ; montant `bigint` `CHECK (> 0)` ; échelonné ou exigé à la 1re échéance                                                                                                                                                                                                                                                 |
| `fee_installment_plans`   | T    | Plans d'échéances d'une grille (intégral, 2, 3 tranches, personnalisé) | étapes `{ label, dueDate, share }` en JSON (parts en points de base, total 10 000) ; un plan par défaut                                                                                                                                                                                                                                 |
| `third_party_payers`      | T    | Tiers payeurs (entreprises, organismes)                                | archivage                                                                                                                                                                                                                                                                                                                               |
| `invoices`                | T    | Factures et avoirs                                                     | `kind` (facture, avoir → facture créditée) ; numéro unique attribué à l'émission ; total, payé, crédité `bigint` (`CHECK payé + crédité ≤ total`) ; → étudiant, inscription, grille, tiers payeur, remise ; index unique : une facture automatique vivante par inscription ; **jamais supprimées, figées dès l'émission** (déclencheur) |
| `invoice_lines`           | T    | Lignes                                                                 | frais (+), remise (−), avoir (+) ; `amount = quantity × unit_amount` ; modifiables seulement en brouillon (déclencheur)                                                                                                                                                                                                                 |
| `invoice_installments`    | T    | Échéances d'une facture                                                | `UNIQUE (invoice_id, rank)` ; montant `> 0` ; somme = total (contrôlée à l'émission) ; brouillon seulement                                                                                                                                                                                                                              |
| `discounts`               | T    | Remises, bourses, exonérations, prises en charge                       | → facture visée, type de frais ; montant ou taux (points de base) ; justification + pièce ; statut (en attente, appliquée, refusée, annulée) ; tiers payeur obligatoire pour une prise en charge ; **jamais supprimées**                                                                                                                |
| `payment_methods`         | T    | Modes de paiement configurables                                        | espèces, virement, chèque, Wave, Orange Money, Free Money…                                                                                                                                                                                                                                                                              |
| `payments`                | T    | Paiements                                                              | référence unique ; montant `bigint` ; statut (valide, annulé + motif) ; **jamais supprimés**                                                                                                                                                                                                                                            |
| `payment_allocations`     | T·H  | Affectation paiement → facture                                         | ajout seul ; montant signé `<> 0` (libération en négatif) ; somme ≤ reste dû (verrous factures puis paiement) ; le trop-perçu = montant − affecté − remboursé (D-63)                                                                                                                                                                    |
| `refunds`                 | T    | Remboursements                                                         | motif ; validation                                                                                                                                                                                                                                                                                                                      |
| `payment_provider_events` | T·H  | Webhooks mobile money                                                  | `UNIQUE (provider, provider_transaction_id)` (idempotence)                                                                                                                                                                                                                                                                              |
| `payment_reminders`       | T·H  | Historique des relances                                                | canal, date                                                                                                                                                                                                                                                                                                                             |
| `cash_registers`          | T    | Caisses                                                                | campus facultatif ; archivage ; jamais supprimées                                                                                                                                                                                                                                                                                       |
| `cash_sessions`           | T    | Sessions de caisse                                                     | fond, attendu, compté, écart (`CHECK difference = counted − expected`) ; une ouverte par caisse et par caissier ; close figée                                                                                                                                                                                                           |
| `cash_transactions`       | T    | Mouvements de caisse                                                   | → payment (recette) ou dépense autorisée                                                                                                                                                                                                                                                                                                |
| `payment_intents`         | T    | Paiements en ligne en cours                                            | `UNIQUE (provider, provider_session_id)` ; en attente, réussi, échoué, expiré → paiement                                                                                                                                                                                                                                                |
| `overdue_notices`         | T·H  | Retards constatés                                                      | `UNIQUE (installment_id)` : `finance.payment_overdue` publié une fois                                                                                                                                                                                                                                                                   |

### Communication (module 16)

| Table                       | Type | Rôle                                                                    |
| --------------------------- | ---- | ----------------------------------------------------------------------- |
| `notification_templates`    | T    | Modèles personnalisés par événement et par canal (D-69)                 |
| `communication_settings`    | T    | Signature et logo des e-mails                                           |
| `notifications`             | T    | Notifications internes (cloche)                                         |
| `notification_deliveries`   | T    | File et journal des envois externes, reprises (D-70) ; jamais supprimés |
| `notification_preferences`  | T    | Préférences par utilisateur, événement et canal                         |
| `announcements`             | T·S  | Annonces ciblées, retirées avec motif (jamais supprimées)               |
| `announcement_recipients`   | T    | Destinataires d'une annonce et lecture                                  |
| `conversations`             | T    | Conversations de la messagerie                                          |
| `conversation_participants` | T    | Participants et dernière lecture                                        |
| `messages`                  | T    | Messages, en ajout seul                                                 |

### Portails (module 17)

| Table              | Type | Rôle                                                                                                    |
| ------------------ | ---- | ------------------------------------------------------------------------------------------------------- |
| `portal_settings`  | T    | Confidentialité de l'étudiant majeur (activée, âge de la majorité) ; une ligne par établissement (D-76) |
| `course_materials` | T·S  | Supports de cours par classe (et matière), fichier dans `files` ; retrait logique (D-77)                |

### Reporting (module 18)

| Table               | Type | Rôle                                                                                                   |
| ------------------- | ---- | ------------------------------------------------------------------------------------------------------ |
| `report_cache`      | T    | Résultat d'un indicateur pour un périmètre (clé sha1), gardé 10 min s'il a coûté 300 ms ou plus (D-80) |
| `dashboard_layouts` | T    | Cartes choisies par un utilisateur pour son tableau de bord ; absente = cartes par défaut              |

Index ajouté : `student_status_history (institution_id, to_status, created_at)` (abandons de la période).

### Extensions (modules 20 à 23)

| Module             | Tables (toutes **T**)                                                                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 21 Stages          | `partner_companies`, `internship_offers`, `internships`, `internship_supervisors`, `internship_evaluations`, `internship_documents`, `defenses`                                                       |
| 20 Santé           | `health_facilities`, `facility_services` (capacité), `rotations`, `rotation_assignments`, `competency_frameworks`, `competencies`, `logbook_entries` (sans donnée de patient), `external_supervisors` |
| 22 Bibliothèque    | `library_categories`, `books`, `book_copies`, `loans`, `library_penalties`, `digital_resources`                                                                                                       |
| 23 RH              | `employees`, `employee_contracts`, `positions`, `leave_requests`, `payroll_records`                                                                                                                   |
| 23 Infrastructures | `buildings`, `floors` (réutilise `rooms`), `equipment`, `equipment_assignments`, `maintenance_records`, `incidents`                                                                                   |
| 23 Alumni          | `alumni_profiles` (consentement explicite), `job_offers`                                                                                                                                              |

## 3. Diagramme du socle

```mermaid
erDiagram
  INSTITUTIONS ||--o{ USER_INSTITUTIONS : "compte"
  USERS ||--o{ USER_INSTITUTIONS : "appartient"
  USERS ||--o{ USER_SESSIONS : "ouvre"
  INSTITUTIONS ||--o{ ROLES : "définit"
  ROLES ||--o{ ROLE_PERMISSIONS : "accorde"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "est accordée"
  USERS ||--o{ USER_ROLES : "reçoit"
  ROLES ||--o{ USER_ROLES : "attribué"
  INSTITUTIONS ||--o{ AUDIT_LOGS : "trace"
  INSTITUTIONS ||--o{ INSTITUTION_MODULES : "active"
  MODULES ||--o{ INSTITUTION_MODULES : "est activé"
  MODULES ||--o{ MODULE_DEPENDENCIES : "dépend"
  INSTITUTIONS ||--o{ SUBSCRIPTIONS : "souscrit"
  SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTIONS : "offre"
  INSTITUTIONS ||--o{ CAMPUSES : "possède"
  CAMPUSES ||--o{ DEPARTMENTS : "regroupe"
  CAMPUSES ||--o{ ROOMS : "contient"
  INSTITUTIONS ||--o{ ACADEMIC_YEARS : "organise"
  ACADEMIC_YEARS ||--o{ ACADEMIC_PERIODS : "découpe"
  INSTITUTIONS ||--o{ NUMBERING_SEQUENCES : "numérote"

  INSTITUTIONS {
    uuid id PK
    string slug UK
    string name
    string status
    string currency "XOF"
    string timezone "Africa/Dakar"
  }
  USERS {
    uuid id PK
    string email UK
    string password_hash "argon2id"
    bool is_platform_admin
    timestamptz deleted_at
  }
  USER_SESSIONS {
    uuid id PK
    string token_hash UK
    uuid user_id FK
    uuid active_institution_id FK
    timestamptz expires_at
    timestamptz revoked_at
  }
  USER_ROLES {
    uuid id PK
    uuid institution_id FK
    uuid user_id FK
    uuid role_id FK
    string scope_type "institution|campus|department|class"
    uuid scope_id
  }
  AUDIT_LOGS {
    uuid id PK
    uuid institution_id FK
    uuid actor_id FK
    string action
    string entity
    uuid entity_id
    jsonb before
    jsonb after
  }
```

## 4. Diagramme du parcours étudiant (vue d'ensemble)

```mermaid
erDiagram
  ADMISSION_CAMPAIGNS ||--o{ APPLICATIONS : "reçoit"
  APPLICATIONS ||--o| ADMISSION_DECISIONS : "aboutit à"
  ADMISSION_DECISIONS |o--o| STUDENTS : "convertie en"
  STUDENTS ||--o{ STUDENT_ENROLLMENTS : "s'inscrit"
  ACADEMIC_YEARS ||--o{ STUDENT_ENROLLMENTS : "pour"
  CLASSES ||--o{ STUDENT_ENROLLMENTS : "dans"
  STUDENTS ||--o{ STUDENT_GUARDIANS : "a"
  STUDENT_ENROLLMENTS ||--o{ INVOICES : "génère"
  INVOICES ||--o{ PAYMENT_ALLOCATIONS : "réglée par"
  PAYMENTS ||--o{ PAYMENT_ALLOCATIONS : "affecté à"
  STUDENTS ||--o{ GRADES : "obtient"
  ASSESSMENTS ||--o{ GRADES : "note"
  STUDENTS ||--o{ ATTENDANCE_RECORDS : "présence"
  STUDENTS ||--o{ GENERATED_DOCUMENTS : "titulaire"
  GENERATED_DOCUMENTS ||--|| DOCUMENT_VERIFICATIONS : "vérifiable par QR"
```

## 5. Points à trancher pendant les modules

- **Inscription multiple** : double cursus autorisé ou non, selon un paramètre (module 07).
- **Avoirs** : tranché au module 14 — `invoices.kind` (`credit_note`) avec la facture créditée (D-59). Les bourses
  sont des remises de type « bourse » (pas de table `scholarships`, D-61).
- **Partitionnement** de `audit_logs` et `activity_logs` par mois si leur volume le justifie (à mesurer au module 18).

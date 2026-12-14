# Permissions d'EDUCORE

> Version 0.1 — 10 décembre 2026 — module 00, partie A. Référence : PRD §3, §8 (règles 11 à 13), §10.
> Source de vérité dans le code : `packages/permissions` (module 01). Ce document en est la version lisible et doit rester synchronisé.

## 1. Principes

- **Nommage** : `<module>.<ressource>.<action>`, par exemple `finance.invoice.create`.
- **Vérification côté serveur, sur chaque route**, par le guard central (`@RequirePermission`). Masquer un bouton côté web ne suffit jamais.
- **Portée** : un rôle est attribué avec une portée (`institution`, `campus`, `department`, `class`). Un directeur de campus a donc `students.student.read` sur **son** campus seulement.
- **Policies** de module pour les accès fins :
  - `teacherCanAccess(classId, subjectId)` : l'enseignant ne voit que ses classes et matières (PRD §8 règle 11) ;
  - `studentIsSelf(studentId)` : l'étudiant ne voit que son propre dossier ;
  - `guardianCanSee(studentId, right)` : le parent ne voit que ses enfants, et seulement selon les droits du lien (PRD §8 règle 12).
- **Refus** : sans la permission → 403 `FORBIDDEN`. Ressource d'un autre établissement → **404** `NOT_FOUND`. Module désactivé → 403 `MODULE_DISABLED`.
- **Pas d'escalade** : on ne peut pas attribuer une permission qu'on n'a pas soi-même, ni retirer le dernier Directeur général. Exception : le titulaire de `roles.assignment.manage` (Directeur général) peut attribuer tous les rôles de son établissement, même ceux dont il n'exerce pas les actions (un enseignant saisit des notes, un comptable tient la caisse : le DG doit pouvoir les inviter).
- **MFA obligatoire** pour les rôles sensibles : Super Admin, Directeur général, Directeur des études, Comptable (indicateur `is_sensitive` du rôle, modifiable par établissement).
- **Audit** : chaque attribution ou retrait de rôle ou de permission est journalisé.

## 2. Rôles par défaut

| Code                     | Rôle (PRD §3)                                      | Portée par défaut                                                    | Sensible (MFA) |
| ------------------------ | -------------------------------------------------- | -------------------------------------------------------------------- | -------------- |
| `SA` `platform_admin`    | Super Admin de la plateforme                       | Plateforme, **sans** accès aux données des établissements (PRD §3.1) | Oui            |
| `DG` `institution_admin` | Directeur général / Administrateur d'établissement | Établissement                                                        | Oui            |
| `DE` `academic_director` | Directeur des études                               | Établissement ou campus                                              | Oui            |
| `SCO` `registrar`        | Responsable de la scolarité                        | Établissement ou campus                                              | Non            |
| `CPT` `accountant`       | Comptable / Responsable financier                  | Établissement                                                        | Oui            |
| `ENS` `teacher`          | Enseignant                                         | Ses affectations (policy)                                            | Non            |
| `ETU` `student`          | Étudiant                                           | Lui-même (policy)                                                    | Non            |
| `PAR` `guardian`         | Parent / Tuteur                                    | Ses enfants, selon les droits du lien (policy)                       | Non            |

Les rôles par défaut sont copiés dans chaque établissement à sa création. Ils ne peuvent pas être supprimés, mais l'établissement peut créer des **rôles personnalisés** (PRD §3.9). Ces modèles seront proposés au module 03 :

| Modèle de rôle personnalisé | Base suggérée                                                              |
| --------------------------- | -------------------------------------------------------------------------- |
| Secrétaire                  | Lecture des étudiants, demandes de documents                               |
| Responsable des admissions  | Admissions complètes, lecture des formations                               |
| Responsable des examens     | Évaluations, sessions d'examen, délibérations (sans validation officielle) |
| Responsable des stages      | Module Stages (et Santé si activé)                                         |
| Bibliothécaire              | Module Bibliothèque                                                        |
| Responsable RH              | Module RH                                                                  |
| Responsable informatique    | Utilisateurs (sans rôles financiers), journal d'audit en lecture           |
| Surveillant                 | Présences : saisie pour plusieurs classes                                  |
| Caissier                    | `finance.payment.create`, `finance.cash.operate`                           |

## 3. Matrice des permissions

Légende : ✅ accordé dans la portée du rôle · 🎯 accordé et limité par une policy (ses classes, lui-même, ses enfants) · — refusé

> Le Super Admin (`SA`) n'a **aucune** permission métier dans un établissement. Il n'y accède qu'avec un accès exceptionnel motivé, limité dans le temps et journalisé (`platform.exceptional_access.request`).

### 3.1 Plateforme (module 19) — hors établissement

| Permission                                                                            | SA  | DG  | Autres |
| ------------------------------------------------------------------------------------- | --- | --- | ------ |
| `platform.institution.create` / `.update` / `.suspend`                                | ✅  | —   | —      |
| `platform.plan.manage` (offres, limites)                                              | ✅  | —   | —      |
| `platform.module.manage` (registre)                                                   | ✅  | —   | —      |
| `platform.subscription.manage`                                                        | ✅  | —   | —      |
| `platform.stats.read` (agrégats sans contenu confidentiel)                            | ✅  | —   | —      |
| `platform.security_log.read`                                                          | ✅  | —   | —      |
| `platform.exceptional_access.request`                                                 | ✅  | —   | —      |
| `platform.exceptional_access.review` (voir et révoquer les accès à son établissement) | —   | ✅  | —      |

### 3.2 Socle de l'établissement (modules 01, 02, 03, 05)

| Permission                                                                      | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ------------------------------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `institution.settings.read`                                                     | ✅  | ✅  | ✅  | ✅  | —   | —   | —   |
| `institution.settings.update`                                                   | ✅  | —   | —   | —   | —   | —   | —   |
| `institution.campus.manage`                                                     | ✅  | —   | —   | —   | —   | —   | —   |
| `institution.department.manage`                                                 | ✅  | ✅  | —   | —   | —   | —   | —   |
| `institution.room.manage`                                                       | ✅  | ✅  | —   | —   | —   | —   | —   |
| `institution.academic_year.manage`                                              | ✅  | ✅  | —   | —   | —   | —   | —   |
| `institution.academic_year.close`                                               | ✅  | —   | —   | —   | —   | —   | —   |
| `institution.signatory.manage`                                                  | ✅  | —   | —   | —   | —   | —   | —   |
| `institution.numbering.manage`                                                  | ✅  | —   | —   | —   | —   | —   | —   |
| `institution.module.toggle` (activer et désactiver dans les limites de l'offre) | ✅  | —   | —   | —   | —   | —   | —   |
| `users.user.read`                                                               | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `users.user.invite`                                                             | ✅  | —   | —   | —   | —   | —   | —   |
| `users.user.update` / `.deactivate`                                             | ✅  | —   | —   | —   | —   | —   | —   |
| `users.session.revoke`                                                          | ✅  | —   | —   | —   | —   | —   | —   |
| `roles.role.read`                                                               | ✅  | ✅  | —   | —   | —   | —   | —   |
| `roles.role.manage` (rôles personnalisés, matrice)                              | ✅  | —   | —   | —   | —   | —   | —   |
| `roles.assignment.manage`                                                       | ✅  | —   | —   | —   | —   | —   | —   |
| `audit.log.read`                                                                | ✅  | —   | —   | —   | —   | —   | —   |
| `dashboard.director.read`                                                       | ✅  | ✅  | —   | —   | —   | —   | —   |

Chaque utilisateur connecté peut toujours gérer son **propre profil** : mot de passe, MFA, sessions. Ce droit implicite ne figure pas au catalogue.

### 3.3 Structure académique (module 04)

| Permission                                                                        | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| --------------------------------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `academics.structure.read` (diplômes, formations, niveaux, classes, UE, matières) | ✅  | ✅  | ✅  | ✅  | 🎯  | —   | —   |
| `academics.structure.manage`                                                      | ✅  | ✅  | —   | —   | —   | —   | —   |
| `academics.curriculum.manage` (maquettes par année, duplication)                  | ✅  | ✅  | —   | —   | —   | —   | —   |
| `academics.grading_rule.manage`                                                   | ✅  | ✅  | —   | —   | —   | —   | —   |
| `academics.material.read` (supports de cours)                                     | ✅  | ✅  | —   | —   | 🎯  | 🎯  | —   |
| `academics.material.publish`                                                      | ✅  | ✅  | —   | —   | 🎯  | —   | —   |

Supports de cours (module 17, D-77) : l'enseignant (🎯) lit et publie pour les classes de ses affectations en cours,
dans ses matières ; l'étudiant (🎯) lit ceux de sa classe d'inscription active ; un support hors portée répond `404`. Le
retrait (jamais une suppression) est réservé à l'auteur ou au droit complet.

### 3.4 Admissions (module 06)

| Permission                                                | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| --------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `admissions.campaign.read`                                | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `admissions.campaign.manage`                              | ✅  | —   | ✅  | —   | —   | —   | —   |
| `admissions.application.read`                             | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `admissions.application.update_status`                    | ✅  | —   | ✅  | —   | —   | —   | —   |
| `admissions.application.review` (évaluer, commenter)      | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `admissions.decision.validate` (décision finale)          | ✅  | ✅  | —   | —   | —   | —   | —   |
| `admissions.fee.confirm` (frais de candidature encaissés) | ✅  | —   | ✅  | ✅  | —   | —   | —   |
| `admissions.application.convert` (en étudiant)            | ✅  | —   | ✅  | —   | —   | —   | —   |

Le candidat n'est pas un rôle du back-office : son compte léger ne voit que son propre dossier (policy `applicantIsSelf`).

### 3.5 Étudiants et inscriptions (module 07)

| Permission                                                                    | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ----------------------------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `students.student.read`                                                       | ✅  | ✅  | ✅  | ✅  | 🎯  | 🎯  | 🎯  |
| `students.student.create` / `.update`                                         | ✅  | —   | ✅  | —   | —   | —   | —   |
| `students.student.update_self` (champs personnels autorisés, PRD §8 règle 13) | —   | —   | —   | —   | —   | 🎯  | —   |
| `students.status.change`                                                      | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `students.enrollment.create` / `.update`                                      | ✅  | —   | ✅  | —   | —   | —   | —   |
| `students.guardian.manage`                                                    | ✅  | —   | ✅  | —   | —   | —   | —   |
| `students.document.validate`                                                  | ✅  | —   | ✅  | —   | —   | —   | —   |
| `students.import.run`                                                         | ✅  | —   | ✅  | —   | —   | —   | —   |
| `students.export.run`                                                         | ✅  | ✅  | ✅  | ✅  | 🎯  | —   | —   |

Application (module 07, `StudentsScope`) : un droit complet attribué sur tout l'établissement donne tous les dossiers ;
attribué sur un campus, un département ou une classe, il donne les étudiants inscrits dans ce périmètre. Les policies :
étudiant → son dossier, parent → les étudiants qui lui sont liés, enseignant → les classes de sa portée (affectations au
module 09). Un dossier hors portée répond `404`. Les exports suivent la même portée.

Droits des liens tuteurs (module 17, D-75) : pour le parent, les notes et résultats, les présences et justificatifs,
les factures, paiements et remises ne portent que sur les enfants dont le lien autorise ce sujet (`canViewResults`,
`canViewAttendance`, `canViewFinance`) ; sinon `404`. `students.student.update_self` (🎯 étudiant) : ses coordonnées
(adresse, téléphone, e-mail, personne à prévenir) et, s'il est majeur et que l'établissement l'autorise, les droits
de ses tuteurs (D-76).

### 3.6 Documents et cartes (module 08)

| Permission                    | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ----------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `documents.template.manage`   | ✅  | —   | ✅  | —   | —   | —   | —   |
| `documents.document.generate` | ✅  | ✅  | ✅  | ✅  | —   | —   | —   |
| `documents.document.read`     | ✅  | ✅  | ✅  | ✅  | —   | 🎯  | 🎯  |
| `documents.document.revoke`   | ✅  | —   | ✅  | —   | —   | —   | —   |
| `documents.request.create`    | ✅  | —   | ✅  | —   | —   | 🎯  | —   |
| `documents.request.approve`   | ✅  | —   | ✅  | —   | —   | —   | —   |
| `documents.card.generate`     | ✅  | —   | ✅  | —   | —   | —   | —   |

La page publique `/verifier/[code]` ne demande aucune permission. Elle n'affiche aucune donnée confidentielle et son débit est limité (30 par minute et par adresse IP, D-31).

Portée (module 08) : la lecture du registre et des demandes suit la portée des dossiers étudiants (§3.5) — l'étudiant
voit ses documents et ses demandes, le parent ceux de ses enfants ; un document sans étudiant (lettre de décision) n'est
visible qu'avec une portée complète. Délivrer une carte depuis la fiche demande en plus `documents.card.generate`.
Annuler une demande : son auteur, ou un titulaire de `documents.request.approve`.

### 3.7 Enseignants (module 09)

| Permission                          | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ----------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `teachers.teacher.read`             | ✅  | ✅  | ✅  | ✅  | 🎯  | —   | —   |
| `teachers.teacher.manage`           | ✅  | ✅  | —   | —   | —   | —   | —   |
| `teachers.contract.manage`          | ✅  | ✅  | —   | ✅  | —   | —   | —   |
| `teachers.assignment.manage`        | ✅  | ✅  | —   | —   | —   | —   | —   |
| `teachers.availability.update`      | ✅  | ✅  | —   | —   | 🎯  | —   | —   |
| `teachers.hours.validate`           | ✅  | ✅  | —   | —   | —   | —   | —   |
| `teachers.payroll.read` (vacations) | ✅  | ✅  | —   | ✅  | 🎯  | —   | —   |

Portée (module 09, D-34) : 🎯 = l'enseignant ne voit que son propre profil, ses affectations, ses heures et ses états de
vacation (le reste répond `404`) et ne modifie que ses disponibilités. Déclarer des heures : l'enseignant sur ses
affectations en cours, ou un titulaire de `teachers.hours.validate` pour tout enseignant. Constater le paiement d'un état
de vacation : `teachers.contract.manage` (D-35, en attendant le module 14). Les classes des affectations en cours
ouvrent à l'enseignant la lecture des dossiers de leurs étudiants (§3.5).

### 3.8 Emplois du temps (module 10)

| Permission                                                          | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ------------------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `schedules.schedule.read`                                           | ✅  | ✅  | ✅  | —   | 🎯  | 🎯  | 🎯  |
| `schedules.schedule.manage`                                         | ✅  | ✅  | —   | —   | —   | —   | —   |
| `schedules.conflict.override` (forcer un avertissement, avec motif) | ✅  | ✅  | —   | —   | —   | —   | —   |
| `schedules.session.complete`                                        | ✅  | ✅  | —   | —   | 🎯  | —   | —   |

Portée (module 10, D-40) : 🎯 = l'enseignant lit ses séances et celles des classes de ses affectations en cours ;
l'étudiant et le parent lisent la classe (le reste répond `404`). Marquer une séance faite : l'enseignant de la séance,
une fois commencée. Forcer un avertissement exige `schedules.conflict.override` et un motif ; un conflit bloquant n'est
jamais forçable (D-39). Les réservations de salles relèvent de `schedules.schedule.manage`.

### 3.9 Présences (module 11)

| Permission                                              | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ------------------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `attendance.record.read`                                | ✅  | ✅  | ✅  | —   | 🎯  | 🎯  | 🎯  |
| `attendance.record.take` (faire l'appel)                | —   | —   | —   | —   | 🎯  | —   | —   |
| `attendance.record.correct` (après verrouillage, tracé) | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `attendance.justification.submit`                       | —   | —   | —   | —   | —   | 🎯  | 🎯  |
| `attendance.justification.review`                       | ✅  | —   | ✅  | —   | —   | —   | —   |
| `attendance.threshold.manage`                           | ✅  | ✅  | —   | —   | —   | —   | —   |

Portée (module 11, D-43) : 🎯 = l'enseignant fait l'appel de ses séances et lit leurs feuilles ; l'étudiant et le
parent lisent le dossier de l'étudiant et déposent ses justificatifs (le reste répond `404`). La surveillance (appel
de n'importe quelle séance avant verrouillage) et les corrections motivées relèvent de `attendance.record.correct`.
Les réglages (verrouillage, tolérance QR) relèvent de `attendance.threshold.manage`.

### 3.10 Évaluations, notes, délibérations (modules 12, 13)

| Permission                                                                             | DG  | DE  | SCO | CPT | ENS | ETU         | PAR         |
| -------------------------------------------------------------------------------------- | --- | --- | --- | --- | --- | ----------- | ----------- |
| `grades.assessment.manage`                                                             | ✅  | ✅  | —   | —   | 🎯  | —           | —           |
| `grades.exam_session.manage`                                                           | ✅  | ✅  | —   | —   | —   | —           | —           |
| `grades.grade.read`                                                                    | ✅  | ✅  | ✅  | —   | 🎯  | 🎯 publiées | 🎯 publiées |
| `grades.grade.enter`                                                                   | —   | —   | —   | —   | 🎯  | —           | —           |
| `grades.grade.validate` (verrouille)                                                   | ✅  | ✅  | —   | —   | —   | —           | —           |
| `grades.correction.request`                                                            | —   | ✅  | —   | —   | 🎯  | —           | —           |
| `grades.correction.approve`                                                            | ✅  | ✅  | —   | —   | —   | —           | —           |
| `deliberations.deliberation.read`                                                      | ✅  | ✅  | ✅  | —   | 🎯  | —           | —           |
| `deliberations.deliberation.manage` (étapes jusqu'à la décision)                       | ✅  | ✅  | —   | —   | —   | —           | —           |
| `deliberations.decision.validate` (validation officielle)                              | ✅  | ✅  | —   | —   | —   | —           | —           |
| `deliberations.results.publish`                                                        | ✅  | ✅  | —   | —   | —   | —           | —           |
| `deliberations.deliberation.reopen` (exceptionnel, motif et audit)                     | ✅  | —   | —   | —   | —   | —           | —           |
| `deliberations.history.import` (promotions passées, depuis l'Excel de l'établissement) | ✅  | ✅  | —   | —   | —   | —           | —           |

Portée (module 12, D-51) : 🎯 = l'enseignant gère les évaluations et saisit les notes de ses affectations en cours
(classe et matière) ; la saisie est réservée à l'enseignant affecté, quel que soit le rôle. L'étudiant et le parent
lisent sur la fiche les évaluations validées. Les barèmes relèvent de `grades.assessment.manage` en droit complet
(D-48). Une correction n'est jamais approuvée par son auteur (D-47).

Portée (module 13, D-57) : l'enseignant (🎯) lit les délibérations des classes où il intervient, sans rien modifier ;
le responsable d'UE (D-52) crée et saisit l'examen de son UE avec `grades.assessment.manage` et `grades.grade.enter`.
L'étudiant et le parent lisent leurs résultats **publiés** et téléchargent leur relevé avec `grades.grade.read`.

### 3.11 Finances (modules 14, 15)

| Permission                                                    | DG  | DE  | SCO | CPT | ENS | ETU | PAR                      |
| ------------------------------------------------------------- | --- | --- | --- | --- | --- | --- | ------------------------ |
| `finance.fee_structure.manage`                                | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.invoice.read`                                        | ✅  | —   | ✅  | ✅  | —   | 🎯  | 🎯 si droit « finances » |
| `finance.invoice.create`                                      | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.invoice.cancel` (avoir, motif)                       | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.discount.request`                                    | ✅  | —   | ✅  | ✅  | —   | —   | —                        |
| `finance.discount.approve` (au-dessus du seuil : DG)          | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.payment.read`                                        | ✅  | —   | —   | ✅  | —   | 🎯  | 🎯 si droit « finances » |
| `finance.payment.create`                                      | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.payment.cancel` (motif, audit)                       | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.payment.pay_online` (mobile money, adaptateur actif) | —   | —   | —   | —   | —   | 🎯  | 🎯                       |
| `finance.refund.request`                                      | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.refund.approve`                                      | ✅  | —   | —   | —   | —   | —   | —                        |
| `finance.cash.operate` (ouvrir, encaisser, clôturer)          | —   | —   | —   | ✅  | —   | —   | —                        |
| `finance.cash.supervise` (journaux, écarts)                   | ✅  | —   | —   | ✅  | —   | —   | —                        |
| `finance.debt.read` / `finance.reminder.send`                 | ✅  | —   | ✅  | ✅  | —   | —   | —                        |
| `finance.report.read`                                         | ✅  | —   | —   | ✅  | —   | —   | —                        |

Portée et règles (module 14) : l'étudiant et le parent ne voient que leurs factures **émises** (jamais les brouillons
ni les remises). Une remise d'un montant au moins égal au seuil des réglages est validée par un détenteur de
`finance.discount.approve` **autre que le demandeur** (D-61). Lecture des grilles : `finance.invoice.create` ; leur
modification : `finance.fee_structure.manage`.

Portée et règles (module 15) : un remboursement est validé par un détenteur de `finance.refund.approve` **autre que
le demandeur** (D-65). Les espèces exigent la session de caisse ouverte de celui qui encaisse ; le DG supervise les
caisses sans encaisser (D-66). Modes de paiement : lecture `finance.payment.read`, modification
`finance.fee_structure.manage`. Étudiant et parent (🎯) : leurs paiements et le paiement en ligne de leurs factures
(portail, module 17).

### 3.12 Communication (module 16)

| Permission                           | DG  | DE  | SCO | CPT | ENS            | ETU | PAR |
| ------------------------------------ | --- | --- | --- | --- | -------------- | --- | --- |
| `communication.template.manage`      | ✅  | —   | ✅  | —   | —              | —   | —   |
| `communication.announcement.publish` | ✅  | ✅  | ✅  | —   | 🎯 ses classes | —   | —   |
| `communication.message.send`         | ✅  | ✅  | ✅  | ✅  | 🎯             | 🎯  | 🎯  |
| `communication.delivery_log.read`    | ✅  | —   | —   | —   | —              | —   | —   |
| `communication.site.manage`          | ✅  | —   | ✅  | —   | —              | —   | —   |

Appliqué (D-72, D-73) : l'enseignant publie une annonce seulement pour ses classes, jamais au personnel ; la
messagerie (🎯) limite les contacts (enseignant : personnel et étudiants de ses classes ; étudiant : personnel et ses
enseignants ; parent : personnel). Tout membre connecté lit les annonces qu'il a reçues et règle ses préférences de
notification ; le contenu des messages n'est visible que des participants.

### 3.13 Reporting (module 18)

| Permission                                     | DG  | DE  | SCO | CPT | ENS | ETU | PAR |
| ---------------------------------------------- | --- | --- | --- | --- | --- | --- | --- |
| `reporting.admin.read` (effectifs, admissions) | ✅  | ✅  | ✅  | —   | —   | —   | —   |
| `reporting.academic.read` (réussite, présence) | ✅  | ✅  | —   | —   | —   | —   | —   |
| `reporting.finance.read`                       | ✅  | —   | —   | ✅  | —   | —   | —   |
| `reporting.export.run`                         | ✅  | ✅  | ✅  | ✅  | —   | —   | —   |

### 3.14 Extensions (modules 20 à 23) — si le module est activé

| Permission                                                                    | DG  | DE  | SCO | CPT | ENS          | ETU | PAR |
| ----------------------------------------------------------------------------- | --- | --- | --- | --- | ------------ | --- | --- |
| `internships.company.manage` / `.internship.manage`                           | ✅  | ✅  | —   | —   | —            | —   | —   |
| `internships.internship.read`                                                 | ✅  | ✅  | ✅  | —   | 🎯 encadrant | 🎯  | —   |
| `internships.evaluation.submit`                                               | —   | —   | —   | —   | 🎯           | —   | —   |
| `health.facility.manage` / `.rotation.manage`                                 | ✅  | ✅  | —   | —   | —            | —   | —   |
| `health.logbook.declare`                                                      | —   | —   | —   | —   | —            | 🎯  | —   |
| `health.logbook.validate` (encadreur, compte externe limité à ses stagiaires) | —   | ✅  | —   | —   | 🎯           | —   | —   |
| `library.catalog.manage` (enseignant : ses ressources)                        | ✅  | ✅  | —   | —   | 🎯           | —   | —   |
| `library.loan.manage`                                                         | ✅  | —   | —   | —   | —            | —   | —   |
| `library.resource.read`                                                       | ✅  | ✅  | ✅  | —   | ✅           | 🎯  | —   |

#### Ressources humaines (module 23a) — colonne RH : rôle « Responsable RH » (sensible, MFA)

| Permission                                    | DG  | DE  | SCO | CPT | ENS | ETU | PAR | RH  |
| --------------------------------------------- | --- | --- | --- | --- | --- | --- | --- | --- |
| `hr.employee.read`                            | ✅  | —   | —   | —   | —   | —   | —   | ✅  |
| `hr.employee.manage`                          | ✅  | —   | —   | —   | —   | —   | —   | ✅  |
| `hr.leave.request` (ses propres congés)       | 🎯  | 🎯  | 🎯  | 🎯  | 🎯  | —   | —   | 🎯  |
| `hr.leave.approve`                            | ✅  | —   | —   | —   | —   | —   | —   | ✅  |
| `hr.payroll.manage` (salaires : confidentiel) | ✅  | —   | —   | —   | —   | —   | —   | ✅  |
| `hr.payroll.export`                           | ✅  | —   | —   | ✅  | —   | —   | —   | ✅  |

`hr.leave.request` 🎯 : seulement pour la fiche employé reliée à son propre compte (« Mes congés »).

| Permission                    | DG  | DE  | SCO | CPT | ENS | ETU        | PAR |
| ----------------------------- | --- | --- | --- | --- | --- | ---------- | --- |
| `facilities.equipment.manage` | ✅  | —   | —   | —   | —   | —          | —   |
| `facilities.incident.report`  | ✅  | ✅  | ✅  | ✅  | ✅  | —          | —   |
| `alumni.profile.update_self`  | —   | —   | —   | —   | —   | 🎯 diplômé | —   |
| `alumni.directory.read`       | ✅  | ✅  | —   | —   | —   | 🎯 opt-in  | —   |
| `alumni.graduate.manage`      | ✅  | —   | ✅  | —   | —   | —          | —   |
| `alumni.offer.manage`         | ✅  | ✅  | ✅  | —   | —   | —          | —   |
| `alumni.stats.read`           | ✅  | ✅  | —   | —   | —   | —          | —   |

`alumni.profile.update_self` 🎯 : seulement pour un compte qui a un diplôme enregistré (module 23c). `alumni.directory.read` 🎯 : un ancien voit l'annuaire seulement s'il y figure lui-même (consentement et inscription à l'annuaire), et n'y voit que les anciens qui l'ont accepté.

Les rôles Bibliothécaire, Responsable des stages, Surveillant et Caissier reçoivent ces permissions par des rôles personnalisés (voir §2).

## 4. Tests exigés (CLAUDE.md §7)

Pour chaque module :

1. Un rôle sans la permission reçoit **403**.
2. Un utilisateur de l'établissement A qui demande une ressource de B, même avec un identifiant valide, reçoit **404**.
3. Chaque policy 🎯 a un test positif (sa classe, son enfant) et un test négatif (la classe d'un collègue, l'enfant d'un autre).

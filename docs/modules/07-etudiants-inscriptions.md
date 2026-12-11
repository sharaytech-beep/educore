# Module 07 — Étudiants et inscriptions

Référence : PRD Module 03 (§3.1 à §3.4) et §8 règle 1 ; prompt `docs/prompts/07-etudiants-inscriptions.md` ; décisions
D-28 et D-29 (`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 07 ») ; permissions : `PERMISSIONS.md` §3.

## 1. Ce que fait le module

Menu **Scolarité → Étudiants** (`/etudiants`), trois onglets : Étudiants, Import, Réinscription en masse.

- **Liste** :
  - filtres année (année de travail par défaut), formation, niveau, classe et statut ; recherche par nom, matricule,
    téléphone ou e-mail ;
  - tri et pagination côté serveur ;
  - export Excel et PDF (papier à en-tête) de la liste filtrée ;
  - seuls les étudiants de la **portée** de l'utilisateur apparaissent (voir §3).
- **Nouvel étudiant** (`/etudiants/nouveau`), en trois étapes : identité, parcours, inscription (facultative).
  - Les dossiers ressemblants sont montrés avant la création : même nom et prénom (et date de naissance si saisie),
    même téléphone ou même e-mail. On confirme si c'est bien un autre étudiant.
  - Le matricule est attribué à l'enregistrement (`ETU26` + 5 chiffres par défaut, paramétrable dans l'établissement).
- **Fiche étudiant** (`/etudiants/:id`) :
  - en-tête : photo (PNG, JPEG ou WebP), matricule, statut, inscription en cours, changement de statut avec motif ;
  - **Identité** : consultation et modification ;
  - **Inscriptions** :
    - nouvelle inscription : première, réinscription, exceptionnelle, transfert, changement de filière, réintégration ;
    - inscription secondaire pour un double cursus ;
    - affectation ou changement de classe ;
    - annulation avec motif ;
  - **Pièces** :
    - dépôt (PDF ou image, 10 Mo), validation ou refus motivé, retrait ;
    - les pièces validées à l'admission sont reprises ;
  - **Tuteurs** :
    - nouveau tuteur, ou tuteur déjà enregistré (fratrie) ;
    - un seul tuteur principal ;
    - droits de consultation : résultats, assiduité, finances ;
  - **Historique** : chaque changement de statut, avec son auteur et son motif.
- **Import** (`/etudiants/import`) :
  - modèle Excel à télécharger ;
  - vérification ligne par ligne : champs, date, sexe, classe et places restantes, doublons en base et dans le fichier ;
  - import « tout ou rien » ou « ligne par ligne » ;
  - une ligne avec un code de classe inscrit l'étudiant dans cette classe.
- **Réinscription en masse** (`/etudiants/reinscription`) : les étudiants actifs d'une classe sont inscrits dans une
  classe de l'année suivante, en une opération « tout ou rien ».

La recherche Ctrl+K trouve les étudiants (nom, matricule). Le tableau de bord affiche les inscrits de l'année et les
nouvelles inscriptions des 30 derniers jours.

## 2. Statuts

```
en attente ──inscription──▶ actif ⇄ suspendu
actif ──▶ abandon | diplômé | exclu | transféré
abandon | exclu | suspendu ──▶ actif (réintégration)
```

Les changements autorisés sont dans `STUDENT_STATUS_TRANSITIONS` (`packages/validation/src/students.ts`). Une première
inscription fait passer un dossier « en attente » à « actif ». Un passage à diplômé, abandon, exclu ou transféré clôt
les inscriptions en cours. Un dossier exclu ou transféré ne peut plus être inscrit tant qu'il n'est pas réintégré.

## 3. Règles et où elles sont garanties

| Règle                                             | Garantie                                                                                                                                                                                                                                                                   |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Un dossier par personne et par établissement      | Doublons signalés à la création (`409 POSSIBLE_DUPLICATE`, confirmation explicite) et à l'import ; compte en ligne unique (`students_user_unique`)                                                                                                                         |
| Matricule unique, sans trou en cas d'échec        | `UNIQUE (institution_id, matricule)` ; compteur verrouillé, consommé dans la transaction de création ; `{YY}` = année de début de l'année académique (D-29)                                                                                                                |
| Une seule inscription principale active par année | Index unique partiel `student_enrollments_one_active_per_year` ; contrôle préalable → `409 ALREADY_ENROLLED`                                                                                                                                                               |
| Pas deux fois la même formation la même année     | Index `student_enrollments_program_unique`                                                                                                                                                                                                                                 |
| Double cursus                                     | Inscription secondaire (`is_secondary`), seulement en plus d'une inscription principale (`409 NO_PRINCIPAL_ENROLLMENT`)                                                                                                                                                    |
| Changement de filière ou transfert                | L'inscription en cours est close (« terminée ») et liée à la nouvelle (`previous_id`)                                                                                                                                                                                      |
| Cohérence année / formation / niveau / classe     | `EnrollmentsService.placement` → `422 INCONSISTENT_STRUCTURE` ; classe archivée → `409` ; année clôturée → `409 ACADEMIC_YEAR_CLOSED`                                                                                                                                      |
| Capacité de la classe                             | `409 CLASS_FULL` (et contrôle global à l'import)                                                                                                                                                                                                                           |
| Statuts selon les transitions, motif obligatoire  | `409 INVALID_TRANSITION`, `400` sans motif ; mise à jour conditionnelle (`409 STATUS_CHANGED` si concurrence)                                                                                                                                                              |
| Historique non modifiable                         | Trigger `educore_append_only` sur `student_status_history`                                                                                                                                                                                                                 |
| Annulation d'inscription motivée                  | CHECK `cancel_reason` quand le statut est « annulée » ; l'inscription reste visible                                                                                                                                                                                        |
| Un seul tuteur principal                          | Mise à jour des autres liens dans la même transaction                                                                                                                                                                                                                      |
| Réinscription en masse tout ou rien               | Une transaction ; la première erreur annule le lot (`409 BULK_REENROLL_FAILED` avec l'étudiant en cause)                                                                                                                                                                   |
| Portée de lecture                                 | `StudentsScope` : droit complet sur l'établissement → tout ; rôle limité à un campus, un département ou une classe → les étudiants inscrits dans ce périmètre ; étudiant → son dossier ; parent → ses enfants ; enseignant → les classes de sa portée. Hors portée → `404` |
| Isolation entre établissements                    | `institution_id` + RLS ; autre établissement → `404`                                                                                                                                                                                                                       |

## 4. Événement consommé

`admission.accepted` (module 06), abonné `students.create_from_admission` :

1. Si la candidature est déjà reliée à un étudiant, rien n'est fait (idempotence, en plus de `domain_event_deliveries`).
2. L'étudiant du même compte en ligne est repris s'il existe. Sinon un dossier est créé avec son matricule, l'identité
   et le parcours de la candidature, et le compte du candidat (portail étudiant).
3. Inscription dans l'année, la formation et le niveau d'entrée. S'il n'y a qu'une classe pour ce niveau et qu'elle a
   de la place, l'étudiant y est affecté. Sinon il est inscrit « classe à affecter » (D-28).
4. Les pièces non refusées du dossier sont reprises, marquées validées.
5. La candidature est reliée à l'étudiant (`AdmissionsContract.linkStudent`).

Si la structure est devenue invalide (année clôturée, formation archivée), le dossier est créé « en attente » sans
inscription : la scolarité l'inscrit à la main.

## 5. Tests

- `apps/api/src/modules/students/__tests__/students.integration.spec.ts` (20 tests, PostgreSQL) :
  - création inscrite, doublons et confirmation, 8 matricules en parallèle, validation, recherche et filtres ;
  - une inscription principale par année, double cursus, classe incohérente (422), classe complète (409) ;
  - changement de filière, changement de classe, annulation motivée, réinscription en masse tout ou rien ;
  - transitions de statut, tuteurs (principal unique, fratrie), pièces (dépôt, refus motivé, fichier), photo ;
  - conversion d'une admission par l'événement (classe unique affectée, une seule fois) ;
  - import (modèle, aperçu, tout ou rien refusé, ligne par ligne), fichier hors modèle ;
  - exports Excel et PDF, isolation (404), refus (403), portée d'un enseignant limitée à sa classe.
- `tests/e2e/specs/etudiants.spec.ts` : recherche d'un étudiant et fiche, création d'un dossier inscrit puis ajout
  d'un tuteur.

## 6. Données de démonstration (`pnpm db:seed`)

Pour chaque institut : 12 étudiants, dont 11 inscrits en « GL L1 groupe A » et un dossier en attente. Il y a aussi deux
tuteurs, dont une mère qui suit deux enfants. Les matricules passent par le compteur : l'API continue la série.

## 7. Reste à faire / limites

- Modification de ses coordonnées par l'étudiant (`students.student.update_self`) : avec le portail étudiant
  (module 17).
- Comptes en ligne des parents et portail parent : module 17 (les droits par lien sont déjà enregistrés).
- Passages en année supérieure d'après les délibérations : module 13 (la réinscription en masse reste manuelle ici).
- Carte étudiant et certificat de scolarité : module 08.
- Les enseignants n'ont pas encore d'affectations (module 09) : leur portée suit les classes de leur rôle.

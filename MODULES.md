# Modules d'EDUCORE

Registre lisible des modules : identifiant, rôle et état. L'ordre et les dépendances sont dans `ROADMAP.md`, l'avancement dans `PROJECT_STATUS.md`. La documentation détaillée de chaque module est dans `docs/modules/`.

| Identifiant     | Module                                                       | Activable par établissement   | Doc                                    | État |
| --------------- | ------------------------------------------------------------ | ----------------------------- | -------------------------------------- | ---- |
| `core`          | Socle : authentification, tenants, permissions, audit        | Non (obligatoire)             | [01](docs/modules/01-socle.md)         | 🟡   |
| `institution`   | Établissement, campus, départements, salles, années          | Non (obligatoire)             | [02](docs/modules/02-etablissement.md) | 🟡   |
| `users`         | Utilisateurs et rôles                                        | Non (obligatoire)             | —                                      | ⬜   |
| `academics`     | Structure académique et règles de calcul                     | Non (obligatoire)             | —                                      | ⬜   |
| `admissions`    | Admissions et candidatures                                   | Oui                           | —                                      | ⬜   |
| `students`      | Étudiants et inscriptions                                    | Oui                           | —                                      | ⬜   |
| `documents`     | Documents, cartes, vérification QR                           | Oui                           | —                                      | ⬜   |
| `teachers`      | Enseignants et affectations                                  | Oui                           | —                                      | ⬜   |
| `schedules`     | Emplois du temps                                             | Oui                           | —                                      | ⬜   |
| `attendance`    | Présences et absences                                        | Oui                           | —                                      | ⬜   |
| `grades`        | Évaluations et notes                                         | Oui                           | —                                      | ⬜   |
| `deliberations` | Délibérations, bulletins, relevés                            | Oui (dépend de `grades`)      | —                                      | ⬜   |
| `finance`       | Frais, facturation, paiements, caisse                        | Oui                           | —                                      | ⬜   |
| `communication` | Notifications, annonces, messagerie                          | Oui                           | —                                      | ⬜   |
| `portals`       | Portails étudiant, enseignant, parent                        | Oui                           | —                                      | ⬜   |
| `reporting`     | Reporting et statistiques                                    | Oui                           | —                                      | ⬜   |
| `internships`   | Stages et entreprises                                        | Oui                           | —                                      | ⬜   |
| `health`        | Extension santé : stages hospitaliers, carnet de compétences | Oui (dépend de `internships`) | —                                      | ⬜   |
| `library`       | Bibliothèque                                                 | Oui                           | —                                      | ⬜   |
| `hr`            | Ressources humaines                                          | Oui                           | —                                      | ⬜   |
| `facilities`    | Infrastructures et équipements                               | Oui                           | —                                      | ⬜   |
| `alumni`        | Anciens étudiants                                            | Oui                           | —                                      | ⬜   |

Désactiver un module **ne supprime jamais ses données** (PRD §6.4, CLAUDE.md §5.9).

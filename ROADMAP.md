# Roadmap d'EDUCORE

> Version 0.1 — 10 décembre 2026. Suivi détaillé : `PROJECT_STATUS.md`. Un prompt par module dans `docs/prompts/`.
> Règle : un module ne démarre que lorsque ses dépendances sont ✅ (Définition de terminé de `CLAUDE.md` §7).

## 1. Modules, phases et dépendances

| # | Module | Phase PRD §14 | Dépend de | Scénarios d'acceptation (PRD §15) |
|---|---|---|---|---|
| 00 | Initialisation du monorepo + infrastructure | Socle | — | — |
| 01 | Socle : authentification, tenants, permissions, audit | 1 · Socle | 00 | 7 |
| 02 | Établissement, campus, départements, salles, années, numérotation | 1 · Socle | 01 | — |
| 03 | Utilisateurs et rôles (administration) | 1 · Socle | 01, 02 | — |
| 04 | Structure académique et règles de calcul | 1 · Socle | 02 | — |
| 05 | Layout, navigation dynamique, registre minimal des modules, tableau de bord v1 | 1 · Socle | 01, 02, 03, 04 | — |
| 06 | Admissions et candidatures | 2 · Scolarité | 04, 05 | 1 |
| 07 | Étudiants et inscriptions | 2 · Scolarité | 04, 05, 06 | 1, 2 |
| 08 | Moteur de documents, cartes étudiantes, vérification QR | 2 · Scolarité | 02, 07 | — |
| 09 | Enseignants et affectations | 3 · Pédagogie | 03, 04 | — |
| 10 | Emplois du temps | 3 · Pédagogie | 02, 09 | — |
| 11 | Présences et absences | 3 · Pédagogie | 07, 09, 10 | 4 |
| 12 | Évaluations et notes | 3 · Pédagogie | 04, 07, 09 | 5 |
| 13 | Délibérations, bulletins, relevés | 3 · Pédagogie | 08, 12 | 5, 6 |
| 14 | Finances : frais, facturation, remises | 4 · Finances | 02, 07 | — |
| 15 | Finances : paiements, échéanciers, impayés, caisse, reçus | 4 · Finances | 08, 14 | 3 |
| 16 | Communication et notifications | 5 · Portails | 05 (+ les événements des modules faits) | — |
| 17 | Portails étudiant, enseignant, parent | 5 · Portails | 07, 08, 10, 11, 12, 13, 15, 16 | 6 |
| 18 | Reporting et statistiques | 5 · Portails | 07, 11, 13, 15 | — |
| 19 | Super Admin SaaS : abonnements, registre complet des modules | 1 → 6 | 01, 05 | 8 (avec 22) |
| 20 | Extension santé : stages hospitaliers, carnet de compétences | 6 · Extensions | 04, 11, 21 (socle stages) | — |
| 21 | Stages et entreprises | 6 · Extensions | 07, 08, 12 | — |
| 22 | Bibliothèque | 6 · Extensions | 08 (14 en option) | 8 |
| 23 | RH, infrastructures, alumni | 6 · Extensions | 02, 07, 13 | — |

## 2. Graphe des dépendances

```mermaid
flowchart TD
  M00[00 Init] --> M01[01 Socle auth/tenant]
  M01 --> M02[02 Établissement]
  M01 --> M03[03 Utilisateurs]
  M02 --> M03
  M02 --> M04[04 Structure académique]
  M01 & M02 & M03 & M04 --> M05[05 Layout + dashboard v1]
  M04 & M05 --> M06[06 Admissions]
  M06 --> M07[07 Étudiants]
  M02 & M07 --> M08[08 Documents]
  M03 & M04 --> M09[09 Enseignants]
  M09 --> M10[10 Emplois du temps]
  M07 & M10 --> M11[11 Présences]
  M07 & M09 --> M12[12 Notes]
  M08 & M12 --> M13[13 Délibérations]
  M07 --> M14[14 Facturation]
  M08 & M14 --> M15[15 Paiements]
  M05 --> M16[16 Notifications]
  M13 & M15 & M16 & M11 --> M17[17 Portails]
  M13 & M15 & M11 --> M18[18 Reporting]
  M05 --> M19[19 Super Admin SaaS]
  M07 & M08 & M12 --> M21[21 Stages]
  M21 & M11 --> M20[20 Extension santé]
  M08 --> M22[22 Bibliothèque]
  M07 & M13 --> M23[23 RH / Infra / Alumni]
```

## 3. Jalons proposés

| Jalon | Modules | Ce qu'on peut montrer |
|---|---|---|
| **J0 — Fondations** | 00 | Monorepo, documentation d'architecture, CI verte, `/api/v1/health` en ligne |
| **J1 — Socle utilisable** | 01 → 05 | Connexion sécurisée (MFA), deux établissements isolés, paramétrage de l'établissement, structure académique, tableau de bord sur données réelles. **Scénario 7** |
| **J2 — Scolarité** | 06 → 08 | Candidature en ligne → admission → étudiant, inscription avec matricule, cartes et attestations à QR. **Scénarios 1 et 2** |
| **J3 — Finances** | 14 → 15 | Facturation automatique, encaissement, reçus, caisse, impayés. **Scénario 3** |
| **J4 — Pédagogie** | 09 → 13 | Enseignants, emplois du temps, appel, notes, délibérations, bulletins PDF. **Scénarios 4, 5, 6** |
| **J5 — Portails et pilotage** | 16 → 19 | Portails étudiant, enseignant et parent, notifications, statistiques, console SaaS. **Scénario 8** (avec 22) |
| **J6 — Extensions** | 21, 20, 22, 23 | Stages, extension santé, bibliothèque, RH, infrastructures, alumni |

**Variante d'ordre.** Le jalon Finances (14-15) peut passer avant la Pédagogie, juste après le module 07, si l'encaissement des frais est la priorité de l'établissement. C'est souvent le cas en début d'année académique.

**Établissement de santé (IUP-Santé).** L'extension santé (20) s'appuie sur le socle des stages (21). On peut l'avancer après J4 si les stages hospitaliers sont prioritaires pour le client.

## 4. Fil rouge de chaque module

Plan validé → schéma et migration → service et tests unitaires → controller et tests d'intégration (dont isolation tenant et permissions) → écrans → e2e → `/verifier NN` → mise à jour de `PROJECT_STATUS.md`, `CHANGELOG.md`, `PERMISSIONS.md` et `docs/modules/NN.md`.

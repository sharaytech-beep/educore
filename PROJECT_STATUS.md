# PROJECT_STATUS — EDUCORE

> À mettre à jour par Claude Code à chaque étape importante. C'est le point de reprise de chaque nouvelle session.

**Dernière mise à jour :** 17 décembre 2026
**Module en cours :** 17 (espace étudiant) : compte ouvert depuis la fiche ou en groupe (D-105), relevé et attestation demandables (D-106), exercices à rendre (D-107), réclamations sur les notes (D-108) ; page « Télécharger l'application » du site (Android et iPhone) en cours ; suite : vérifier le parcours de l'espace étudiant à l'écran
**Prochain prompt à lancer :** refonte visuelle du site public d'IUP-Santé (demandes du 13/12/2026), puis module 22 (suite)
**Dépôt :** https://github.com/sharaytech-beep/educore (branche `main`)

## Avancement des modules

| #   | Module                                                                | Statut          | Tests                                         | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------- | --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 00  | Initialisation du monorepo + infrastructure                           | 🟡 A + B faites | 25 unitaires/intégration ✅                   | Monorepo, API `/api/v1/health`, web, CI, Docker, k8s. Non vérifié : `/health` 200 avec vraie base + Redis, e2e Playwright                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 01  | Socle : authentification, tenants, permissions, audit                 | 🟡 développé    | 78 ✅                                         | Reste : e2e, Redis et SMTP réels, vérification sur le serveur                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 02  | Établissement, campus, départements, années académiques               | 🟡 développé    | 42 ✅                                         | Reste : export Excel/PDF (module 05), e2e                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 03  | Utilisateurs et rôles (UI d'administration)                           | 🟡 développé    | 21 ✅ + e2e                                   | Fait : utilisateurs (liste, export, fiche, sessions), invitations, rôles et matrice, journal filtré. Portée « classe » (module 04), « Mon compte » : nom et sessions. Reste : vérification sur le serveur                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 04  | Structure académique : diplômes, filières, niveaux, classes, matières | 🟡 développé    | 16 ✅ + 24 moteur + e2e                       | Fait : diplômes, formations, niveaux, spécialités, matières, maquettes par année, classes, règles de calcul versionnées, moteur exact et simulateur. Reste : règle réelle d'IUP-Santé (question 4)                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 05  | Layout, navigation dynamique, tableau de bord v1                      | 🟡 développé    | 13 ✅                                         | Fait : registre des modules, recherche Ctrl+K, notifications, DataTable + export Excel, `/dashboard/summary`. Export PDF des tableaux fait (module 07). Sélecteur de campus fait (D-46)                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 06  | Admissions et candidatures                                            | 🟡 développé    | 18 ✅ + e2e                                   | Fait : campagnes, pièces exigées, espace candidat `/candidater/<slug>`, machine à états, évaluation confidentielle, décision validée, lettres PDF, conversion idempotente (`admission.accepted`). Reste : paiement en ligne (module 15), antivirus                                                                                                                                                                                                                                                                                                                                                                                                     |
| 07  | Étudiants et inscriptions                                             | 🟡 développé    | 20 ✅ + e2e                                   | Fait : dossiers et matricules, doublons, inscriptions (double cursus, changement de filière, capacité), statuts tracés, tuteurs, pièces, photo, import, réinscription en masse, exports Excel/PDF, portée de lecture, création depuis `admission.accepted`. Portails et coordonnées modifiables par l’étudiant au module 17                                                                                                                                                                                                                                                                                                                            |
| 08  | Moteur de documents, cartes étudiantes, vérification QR               | 🟡 développé    | 22 ✅ + e2e                                   | Fait : modèles personnalisables (D-30), registre numéroté avec empreinte, QR et page publique `/verifier` (D-31), certificats, attestations, cartes CR80 et planches, demandes, lettres de décision officielles (D-33). Reste : file BullMQ (D-32), notifications (16)                                                                                                                                                                                                                                                                                                                                                                                 |
| 09  | Enseignants et affectations                                           | 🟡 développé    | 26 ✅ + e2e                                   | Fait : profils (avec ou sans compte), pièces, contrats sans chevauchement, disponibilités (D-37), affectations et policy `teacherCanAccess` (D-34), heures déclarées et validées (D-36), bilan et heures complémentaires, états de vacation (D-35). Reste : heures issues des séances (10), lien finance (14)                                                                                                                                                                                                                                                                                                                                          |
| 10  | Emplois du temps                                                      | 🟡 développé    | 34 ✅ + e2e                                   | Fait : emplois du temps par classe, séries hebdomadaires matérialisées (D-38), séances ponctuelles, conflits bloquants et avertissements forçables avec motif, contrôle sous verrou et exclusions GiST (D-39), exceptions, remplacement, annulation, séance faite → heures du module 09 (D-41), calendrier semaine/jour/liste avec glisser-déposer, exports PDF et iCal, réservations de salles (D-42). Reste : notifications (16)                                                                                                                                                                                                                     |
| 11  | Présences et absences                                                 | 🟡 développé    | 24 ✅ + e2e                                   | Fait : appel de l'enseignant depuis ses cours du jour (téléphone, photos), surveillance et corrections motivées après verrouillage (D-43), pointage QR tournant toutes les 30 s (D-44), justificatifs avec pièce et examen (absences excusées et tracées), seuils par défaut et par formation avec alerte unique (D-45), fiche étudiant (onglet Absences), statistiques et export Excel. Reste : notifications (16), biométrie                                                                                                                                                                                                                         |
| 12  | Évaluations et notes                                                  | 🟡 développé    | 11 + 7 moteur ✅ + e2e                        | Fait : barèmes numériques et par niveaux (D-48), évaluations rattachées aux composantes de la règle, grille de saisie au clavier avec sauvegarde automatique, ABS / DISP, import et export Excel, validation et verrouillage en base, corrections demandées et approuvées (D-47), moyennes de matière en cache avec la version de la règle (D-50), sessions d'examen avec épreuves, salles, surveillants, candidats, émargement et convocations (D-49), onglet Notes de la fiche. Reste : exclusion des impayés (finances), contrôle des salles d'examen contre l'emploi du temps                                                                      |
| 13  | Délibérations, bulletins, relevés                                     | 🟡 développé    | 5 + 4 moteur + 14 ✅ + e2e                    | Fait : examen et rattrapage d'UE saisis par le responsable d'UE (D-52), délibérations en 9 étapes avec contrôle des notes, calcul par le moteur, propositions, cas limites, rangs, jury, décisions motivées et points de jury, validation qui verrouille en base, publication, réouverture motivée (D-54, D-55), relevés page entière au modèle de l'établissement (3 au choix, D-53), attestation de réussite, PV, listes, relevé dans « Mes notes » (D-56, D-57). Reste : format de numéro de l'attestation (question 13), écart de moyenne de bloc ESMT (question 14), notifications (16)                                                           |
| 14  | Finances : frais, facturation, remises                                | 🟡 développé    | 14 + 16 ✅ + e2e                              | Fait : grilles tarifaires et plans d’échéances, types de frais, facturation automatique à l’inscription (grille la plus précise, D-60), manuelle et depuis la fiche, émission sans trou, « en retard » calculé (D-58), facture émise immuable et avoirs (D-59), remises/bourses/prises en charge avec seuil et second validateur, tiers payeurs (D-61), catégorie tarifaire, onglet Finances, PDF et exports. Reste : paiements (module 15), relances (16), portail (17).                                                                                                                                                                              |
| 15  | Finances : paiements, échéanciers, impayés, caisse, reçus             | 🟡 développé    | 14 + 17 ✅ + e2e                              | Fait : paiements au guichet avec affectation automatique ou choisie et trop-perçu (D-63), reçus numérotés avec QR (D-62), annulation motivée, avoir sur facture payée (D-64), remboursements à deux personnes (D-65), caisses et sessions avec clôture et écart (D-66), impayés et relances manuelles et automatiques (D-68), Wave Checkout avec webhook signé (D-67), tableaux financiers et indicateurs du tableau de bord, **paiement Mobile Money déclaré avec capture d’écran et vérifié par le service financier (D-91, 10 tests)**. Reste : clés Wave et Orange Money (question 6), SMS (16).                                                   |
| 16  | Communication et notifications                                        | 🟡 développé    | 7 + 16 ✅ + e2e                               | Fait : modèles par événement et par canal avec variables et aperçu (D-69), file d'envoi avec reprises et journal (D-70), e-mail, SMS Orange et WhatsApp Business (D-71), destinataires selon les autorisations des tuteurs et préférences (D-72), annonces ciblées, messagerie (D-73), cloche SSE (D-74), relances et candidatures branchées. Liens des portails ajoutés au module 17. Reste : clés SMS et WhatsApp (question 7).                                                                                                                                                                                                                      |
| 17  | Portails étudiant, enseignant, parent                                 | 🟡 développé    | 13 ✅ + e2e                                   | Fait : portails `/etudiant`, `/enseignant`, `/parent` pensés pour le téléphone, redirection après connexion (D-78), **espace étudiant ouvert par invitation e-mail, depuis la fiche ou en groupe depuis la liste (D-105, 5 tests)**, relevé et attestation demandables (D-106), exercices à rendre (D-107), réclamations sur les notes (D-108), droits des liens tuteurs appliqués à toutes les routes (D-75), coordonnées modifiables par l’étudiant, confidentialité de l’étudiant majeur (D-76), supports de cours (D-77), liens des notifications par portail, application installable (PWA). Reste : réponse à la question 8, notifications push. |
| 18  | Reporting et statistiques                                             | 🟡 développé    | 22 ✅                                         | Fait : indicateurs déclarés par les modules (D-79), cache (D-80), rapports administratif / pédagogique / financier filtrables avec exports Excel et PDF, comparatifs annuels, tableau de bord du directeur personnalisable (Recharts), définitions D-81 et D-82, test de charge 10 000 étudiants. Reste : suite complète et e2e à relancer (PostgreSQL arrêté, disque C: plein).                                                                                                                                                                                                                                                                       |
| 19  | Super Admin SaaS : abonnements, registre des modules                  | 🟡 développé    | 13 ✅                                         | Fait (D-85) : console `/admin-plateforme` (établissements, création avec invitation du directeur, suspension, offres et limites appliquées côté serveur, modules à la carte, paiements d’abonnement annulables, registre et maintenance, journal de sécurité), accès exceptionnel demandé depuis la console et révocable par la direction, scénario 8 testé. Sans abonnement : aucune limite (cas d’IUP-Santé). Reste : e2e, vérification à l’écran                                                                                                                                                                                                    |
| 20  | Extension santé : stages hospitaliers, carnet de compétences          | 🟡 développé    | 9 ✅                                          | Fait (D-90) : services hospitaliers et capacités, plans de rotations avec répartition proposée et grille ajustable, référentiels de compétences (propositions à valider), carnet de stage (déclaration, validation par l’encadreur, niveaux), espace encadreur dans le portail enseignant, démo. Reste : export PDF du carnet, vérification à l’écran, e2e                                                                                                                                                                                                                                                                                             |
| 21  | Stages et entreprises                                                 | 🟡 développé    | 9 ✅                                          | Fait (D-90) : partenaires et conventions, encadreurs (compte relié), stages, présences, rapport, évaluations encadreur et tuteur, soutenance, validation avec note finale, portails étudiant et enseignant. Reste : convention de stage PDF (module 08), note transmise au module Notes, alertes de fin de stage, e2e                                                                                                                                                                                                                                                                                                                                  |
| 22  | Bibliothèque                                                          | 🟡              | 12/12/2026                                    | Bibliothèque numérique faite (D-89 : ressources par matière, accès par formation, enseignants auteurs, page du site). Reste : catalogue physique, prêts, retards, pénalités.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 23  | RH, infrastructures, alumni                                           | ✅              | 27 (RH) + 14 (infrastructures) + 18 (anciens) | 23a RH ✅ (D-93) : personnel, contrats, absences, dossier, congés en jours ouvrés, rémunérations du mois et export ; `docs/modules/23a-ressources-humaines.md`. 23b infrastructures ✅ (D-94) : bâtiments et étages, inventaire numéroté avec historique, maintenance, incidents signalés par le personnel ; `docs/modules/23b-infrastructures.md`. 23c anciens étudiants ✅ (D-95) : à diplômer depuis les délibérations, registre et import, offres, annuaire réciproque, insertion masquée sous 5 réponses, espace « Anciens » du portail ; `docs/modules/23c-anciens-etudiants.md`.                                                                |

Légende : ⬜ non commencé · 🟡 en cours · ✅ terminé (selon la « Définition de terminé » de CLAUDE.md)

## Scénarios d'acceptation (PRD §15)

| #   | Scénario                                               | Statut                                              |
| --- | ------------------------------------------------------ | --------------------------------------------------- |
| 1   | Admission → conversion en étudiant sans ressaisie      | ⬜                                                  |
| 2   | Inscription → matricule + dossier                      | ⬜                                                  |
| 3   | Facture 500 000 / payé 200 000 / solde 300 000 + reçu  | ✅ (API + e2e, module 15)                           |
| 4   | Appel → absences dans le dossier                       | ⬜                                                  |
| 5   | Notes → moyennes configurées → publication             | 🟡 (API testée, module 13)                          |
| 6   | Bulletin PDF depuis le portail étudiant                | 🟡 (API testée ; e2e si résultat publié, module 17) |
| 7   | Isolation entre deux établissements                    | 🟡 (API testée, modules 01–02)                      |
| 8   | Désactivation de la Bibliothèque sans perte de données | 🟡 (API testée, module 19)                          |

## Bugs connus

—

## Décisions en attente

### Décisions d'architecture

D-09 (outbox + BullMQ), D-11 (worker PDF séparé) et D-13 (déploiement k8s comme Transit / Espoir) sont **acceptées**.

- Version de pnpm fixée à 10.34.9 (celle installée sur les postes), au lieu de 9.15.0 prévue dans le kit.
- Domaine provisoire : `educore.sharay.tech` (à confirmer, question 3).

**À valider au retour (prises en autonomie, modules 05 et 08 à 15)** :

- D-30 : modèles de documents personnalisables (défaut dans le code, personnalisation versionnée, langage `{{ }}` minimal).
- D-31 : vérification publique (code de 20 caractères, nom masqué, motif de révocation jamais public, 30 vérifications/min/IP).
- D-32 : cartes d'une classe générées sans file BullMQ tant que Redis n'est pas déployé (200 par lot).
- D-33 : découpage `documents` / `student-documents` ; lettres d'admission et de refus devenues documents officiels.
- D-34 : profil enseignant avec ou sans compte (rôle attribué à part) ; enseignant limité à ses données ; affectation terminée, jamais supprimée.
- D-35 : vacations = heures validées payables × taux du contrat à la date ; service annuel des permanents non payé ; paiement constaté par `teachers.contract.manage` en attendant la finance.
- D-36 : heures déclarées par l'enseignant puis validées par la direction des études, en attendant les séances du module 10.
- D-37 : disponibilités hebdomadaires et indisponibilités ponctuelles dans deux tables.
- D-38 : séries hebdomadaires matérialisées en séances (60 au plus), exceptions, fin de série par annulation.
- D-39 : conflits bloquants (salle, enseignant, classe, réservation, hors période, salle archivée) et avertissements forçables avec motif (capacité, indisponibilité, hors disponibilités, volume prévu).
- D-40 : pas de brouillon ni de publication ; séance visible dès l'enregistrement, événement `schedule.changed`.
- D-41 : remplacement = autre affectation de la même classe et matière ; séance faite → heures « à valider » du module 09.
- D-42 : export PDF en liste (pas de grille), iCal en UTC ; réservations de salles gérées par `schedules.schedule.manage`.
- D-43 : appel par l'enseignant de la séance ; surveillance et corrections motivées par `attendance.record.correct` (DG, DE, scolarité) ; appel ouvert 30 min avant, verrouillé 48 h après la fin (réglable).
- D-44 : pointage QR à jeton signé tournant toutes les 30 s, un pointage par étudiant et par séance, retard après 15 min (réglable) ; pas de géolocalisation ni de biométrie pour l'instant.
- D-45 : justificatif accepté → absences excusées par corrections tracées ; seuils par défaut et par formation (absences, taux dès 5 séances, retards) ; alerte enregistrée une fois, jamais retirée, sans sanction automatique.
- D-46 : sélecteur de campus affiché à partir de deux campus, mémorisé dans la session, filtre par défaut des listes (classes, étudiants, départements, salles), pas une restriction d'accès.
- D-47 : évaluation brouillon → ouverte → close → validée ; validation = verrou en base ; correction demandée (enseignant ou DE), approuvée par DG/DE mais jamais par son auteur.
- D-48 : barèmes numériques ou par niveaux (valeur ou non compté), gérés par la direction ; évaluation rattachée à une composante de la règle ; conversion proportionnelle, moyenne des évaluations d'une composante par coefficient.
- D-49 : épreuve = évaluation d'examen planifiée (salle, surveillants) ; candidats depuis les classes, exclusion motivée ; exclusion des impayés inactive avant les finances.
- D-50 : moyennes de matière en cache (évaluations validées seulement), avec règle et version ; UE, périodes et décisions au module 13.
- D-51 : saisie réservée à l'enseignant affecté ; l'étudiant et le parent ne voient que les évaluations validées.
- D-52 : composantes de la règle par matière ou par UE ; examen et rattrapage d'UE saisis par le responsable d'UE désigné par classe (format IUP-Santé : EF 40 % par matière, ES 60 % par UE).
- D-53 : relevés et attestation en « page entière » reproduisant le document de l'école ; 3 relevés par défaut (IUP-Santé, EC2LT, ESMT), choisis dans les réglages ; QR au lieu du code-barres ESMT.
- D-54 : 9 étapes ; validation = verrou en base ; réouverture par le DG seul, motivée, qui révoque les documents émis.
- D-55 : calcul par le moteur, propositions (rattrapage ou ajourné selon les réglages), mentions et marge des cas limites réglables, points de jury (5 au plus) et écarts motivés et historisés.
- D-56 : documents après validation seulement, émis une fois ; attestation pour la délibération annuelle ; numérotation générale des documents en attendant le format d'IUP-Santé.
- D-57 : enseignant en lecture sur ses classes ; étudiant et parent voient les résultats publiés ; passages proposés pour la réinscription, jamais automatiques.
- D-58 : statuts de facture, « en retard » calculé (pas de traitement de nuit) ; avoirs imputés sur les dernières échéances, paiements sur les premières ; numéro attribué à l'émission.
- D-59 : facture émise immuable et jamais supprimée ; correction par avoir dans la limite du reste dû ; annulation = avoir du reste dû, refusée s'il y a des paiements.
- D-60 : grille la plus précise (niveau > formation > catégorie > type d'inscription) ; facturation et émission automatiques à l'inscription (réglables) ; frais non échelonnés à la 1re échéance ; catégorie tarifaire dans le dossier.
- D-61 : une table pour toutes les remises, chacune sur une facture ; seuil (100 000 FCFA par défaut) puis second validateur autre que le demandeur ; prise en charge = avoir + facture au tiers payeur. Question : second seuil réservé au DG ?
- D-62 : référence du paiement = numéro de reçu (séquence « Reçus ») ; reçu officiel avec QR, émis après validation, régénérable, révoqué à l'annulation.
- D-63 : affectation par facture (échéances implicites, les plus anciennes d'abord, hors tiers payeurs) ; pas de table de trop-perçus : part non affectée du paiement ; affectations en ajout seul.
- D-64 : avoir possible sur une facture payée ; l'excédent payé devient un trop-perçu remboursable.
- D-65 : remboursement sur trop-perçu, réservé à la demande, validé par un autre que le demandeur (DG), puis versé.
- D-66 : une session ouverte par caisse et par caissier ; espèces seulement dans sa caisse ouverte ; écart motivé ; DG superviseur sans encaissement.
- D-67 : Wave Checkout (webhook signé, idempotent, confirmation serveur) ; Orange Money désactivé jusqu'à sa spécification ; clés dans `.env`.
- D-68 : retards et relances par un minuteur de l'API (pas de Redis) ; paliers J+7 et J+30 ; notification + e-mail.
- D-69 : événements notifiés et modèles par défaut dans le code ; modèle personnalisable par établissement, événement et canal ; variables `{{x}}` sans logique, inconnues refusées.
- D-70 : file d'envoi en base (pas de Redis) ; reprises 1/5/15/60/180 min, 6 tentatives ; canal non configuré = « Non envoyé ».
- D-71 : SMS par Orange Developer, WhatsApp par l'API Cloud de Meta (un modèle approuvé à un paramètre), e-mail SMTP avec logo et signature ; aucun envoi simulé.
- D-72 : tuteurs filtrés par les autorisations du lien ; événements obligatoires hors préférences ; annonce : notification toujours, enseignant limité à ses classes.
- D-73 : contacts de la messagerie selon le profil ; contenu des messages hors journal d'audit.
- D-74 : cloche en SSE avec repli sur rafraîchissement ; liens du portail au module 17.
- D-75 : droits des liens tuteurs (résultats, présences, finances) appliqués à toutes les routes, pas seulement aux notifications (404 sans droit).
- D-76 : l'étudiant majeur peut restreindre l'accès de ses tuteurs (réglage de l'établissement, activé par défaut, majorité à 18 ans) ; accès des parents ouvert par défaut (question 8).
- D-77 : supports de cours par classe et matière (PDF, images, Word, PowerPoint, Excel ; 25 Mo) ; nouvelles permissions `academics.material.*`.
- D-78 : portails mobiles réutilisant les API des modules ; redirection après connexion pour les comptes sans rôle de personnel ; PWA sans cache de données.
- D-79 : indicateurs déclarés par chaque module (SQL agrégé, permission propre) ; jointures en lecture seule des tables de structure.
- D-80 : cache des indicateurs coûteux (≥ 300 ms) pendant 10 min, « Actualiser » recalcule ; pas de précalcul BullMQ.
- D-81 : taux de réussite sur la délibération de référence (annuelle, sinon dernière période ; le rattrapage remplace la session normale).
- D-82 : définitions du chiffre d'affaires, de l'encaissé (affecté si filtre de structure), du recouvrement, du taux d'admission (admis ÷ décidés) et d'abandon.
- D-85 : un établissement sans abonnement n'a aucune limite et garde tous ses modules (IUP-Santé n'a pas à souscrire d'offre) ; pour couper un client, on le suspend.

### Questions ouvertes (à poser au client ou à trancher)

1. **Nom et marque** : proposition = produit « EDUCORE », IUP-Santé étant le premier établissement (son nom et son logo sur ses écrans et documents). À confirmer.
2. **Livrable immédiat** : documents d'analyse seuls, ou aussi une première version en ligne (connexion + `/health`) ?
3. **Hébergement** : serveur de l'équipe (`*.sharay.tech`) ou serveur du client ? Quel domaine ? Pays d'hébergement (exigence éventuelle de la CDP sur la localisation des données) ?
4. **Règlement des études d'IUP-Santé** : système LMD ? notes sur 20 ? compensation (entre matières, entre UE) ? seuils de validation et de rattrapage ? Indispensable pour le module 04.
5. **Formats de numérotation** : matricule, facture, reçu (ex. `IUPS-2027-00001`).
6. **Paiements mobiles** : en attendant, les étudiants déclarent leurs paiements Mobile Money avec une capture d'écran, vérifiée par le service financier (D-91) ; il faut les numéros marchands à afficher (Finances › Réglages › Modes de paiement). Comptes marchands Wave et Orange Money disponibles ? Wave est prêt (API Checkout) : il faut la clé d'API et le secret du webhook, et déclarer l'adresse du webhook chez Wave. Orange Money : fournir la spécification de l'API marchande Sonatel et les clés.
7. **SMS / WhatsApp** : choix du fournisseur SMS à faire par le client (en attendant, les notifications partent dans l'application et par e-mail). Le module 16 est prêt pour l'API SMS d'Orange (identifiants `client_id` / `client_secret` d'Orange Developer, numéro expéditeur, nom d'expéditeur) et pour WhatsApp Business (numéro, jeton d'accès, nom d'un modèle approuvé par Meta à un paramètre). Fournir ces clés ? Expéditeur des e-mails (domaine, boîte SMTP) ?
8. **Parents d'étudiants majeurs** : accès par défaut ouvert ou fermé ? Retenu en attendant (D-76) : ouvert, l'étudiant majeur peut le restreindre lui-même ; l'établissement peut couper cette possibilité ou changer l'âge de la majorité.
9. **Multi-campus** : IUP-Santé a-t-il plusieurs campus ?
10. **Extension santé** : liste des hôpitaux et services partenaires, référentiel de compétences par filière ; priorité par rapport aux autres modules ?
11. **Langue** : français uniquement, ou anglais prévu ?
12. **Projet test** mentionné par le client : à récupérer pour le comparer avec ce plan.
13. **Numéro de l'attestation d'IUP-Santé** (`AA2425LSIO-I_A081`) : format exact (année, code de la formation, lettre, compteur par formation ou global) ?
14. **Bulletin ESMT** : la moyenne du bloc (16,36) ne correspond pas à la moyenne des modules pondérée par les coefficients (15,88) ; quelle règle applique l'école ?
15. **Tarifs d'IUP-Santé** : grilles par formation et niveau, catégories (nationaux, étrangers…), nombre et dates des tranches, seuil de validation des remises (100 000 FCFA proposé), modèle de facture de l'école à reproduire ?

### Risques techniques

| #    | Risque                                                                                             | Impact                                                              | Parade                                                                                                                     |
| ---- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| R-01 | RLS + Prisma : Prisma ne gère pas les variables de session ; surcoût d'une transaction par requête | Fuite de données si mal fait ; performance                          | Extension Prisma + `set_config(…, true)` ; tests « SQL brut sans contexte bloqué » ; mesure de la performance au module 01 |
| R-02 | PostgreSQL partagé sur le serveur : il faut créer **deux rôles** (owner et app sans `BYPASSRLS`)   | La RLS ne protège rien si l'application est propriétaire des tables | Script de création de base adapté (modèle `creer-base.sh` de Sharay Espoir), vérifié à la mise en ligne                    |
| R-03 | Image API alourdie par Chromium (≈ 400 Mo, mémoire)                                                | Démarrages lents, OOM                                               | Worker séparé (D-11), limites mémoire, file `pdf`                                                                          |
| R-04 | Nouveaux services à état sur le cluster (Redis, volume des fichiers)                               | Perte de fichiers si le volume est supprimé                         | Volume `local-path` en `Retain`, sauvegarde quotidienne du volume + `pg_dump`, procédure de restauration testée            |
| R-05 | Moteur de notes (LMD, compensation, capitalisation) complexe et propre à chaque établissement      | Résultats officiels faux                                            | Règles en base, moteur pur testé exhaustivement, simulateur validé par la direction des études (module 04)                 |
| R-06 | Concurrence sur la numérotation et les paiements                                                   | Doublons, sur-affectation                                           | `UPDATE … RETURNING` et `SELECT … FOR UPDATE` en transaction ; tests de 100 appels parallèles                              |
| R-07 | API mobile money (Wave, Orange Money) : contrats, sandbox, webhooks publics                        | Retard du module 15                                                 | Adaptateurs derrière une interface ; adaptateur désactivé sans clés (jamais de paiement simulé)                            |
| R-08 | Monorepo pnpm alors que les autres projets de l'équipe sont en npm                                 | Dockerfiles et CI à adapter                                         | `corepack` + `turbo prune --docker` + `pnpm fetch`                                                                         |
| R-09 | Périmètre très large (24 modules) face aux échéances                                               | Livraisons partielles                                               | Jalons J0 → J6 (`ROADMAP.md`) ; chaque jalon est démontrable sur données réelles                                           |
| R-10 | Performance avec des milliers d'étudiants (PRD §13)                                                | Lenteur du tableau de bord                                          | Index `institution_id` en tête, `pg_trgm`, pagination serveur, caches d'indicateurs, seed de charge au module 18           |
| R-11 | Fuseau horaire : serveurs en UTC, établissement en `Africa/Dakar`                                  | Dates décalées (échéances, séances)                                 | `timestamptz` en base, conversion à l'affichage, `date` pour les dates civiles, tests dédiés                               |
| R-12 | Conformité (loi 2008-12, CDP)                                                                      | Juridique                                                           | Minimisation, export et rectification, conservation paramétrable ; déclaration CDP à la charge du client                   |

## Design de l'interface (avancé du module 05, 10/12/2026)

- Demande de la direction : construire dès maintenant dans le design final (PRD §9) plutôt qu'avec une interface provisoire.
- Fait : sidebar bleu nuit repliable (tiroir sur mobile) construite depuis un registre filtré par permissions (`lib/nav.ts`),
  header avec changement d'établissement, sélecteur d'année et menu profil, notifications de réussite/erreur, en-têtes de
  page, tableaux, cartes d'indicateurs lus en base, page « Mon compte », pages de connexion avec panneau de marque.
- Volontairement absent tant que ce n'est pas branché (aucune fonctionnalité factice) : recherche globale, cloche de
  notifications, entrées de menu des modules non développés.

## Vérifications du module 04 (11/12/2026)

- ✅ `pnpm lint`, `pnpm typecheck` (hors régénération Prisma bloquée par l'API en marche sous Windows), tests : shared 38
  (dont 24 du moteur), validation 20, database 17, API 135 (dont 16 du module).
- ✅ e2e Playwright : 6 tests verts (structure → maquette, simulateur), sur les données du seed.
- ✅ Parcours réel (API et site compilés) : pages `/academique/*` 200, maquette L1 à 60 crédits, simulateur (décision
  « Ajourné » à 9,66 avec 20/60 crédits sur la règle LMD avec compensation), règle applicable résolue, export Excel.
- ⬜ Règle réelle d'IUP-Santé : en attente de son règlement des études (question 4).
- Décisions prises pendant le module : D-20 (structure permanente, maquettes par année), D-21 (valeurs figées),
  D-22 (numérotation des périodes), D-23 (règles versionnées immuables, résolution par précision, moteur exact).

## Vérifications du module 02 (10/12/2026)

- ✅ `pnpm lint`, `pnpm typecheck`, `pnpm test` (148 tests : shared 11, permissions 13, validation 15, database 17, API 92), `pnpm build`.
- ✅ Couleurs de l'établissement (D-18) : réglées pour l'Institut A aux couleurs IUP-Santé, vérifiées dans la page servie.
- ✅ 21 tests d'intégration du module sur PostgreSQL (compte soumis à la RLS) : dates, chevauchements, année courante unique,
  clôture, données liées, fichiers, 100 numéros en parallèle sans doublon, isolation A/B (404), permissions (403).
- ✅ Parcours réel (API et site compilés) : pages `/etablissement/*` avec le directeur de l'Institut A, dépôt du logo
  (écrit dans `storage/`), choix de l'année dans le header, origine étrangère refusée.
- ⬜ Export Excel/PDF des tableaux (prévu avec le `DataTable` du module 05), e2e Playwright.
- Décisions prises pendant le module : stockage sur disque comme Transit (D-10 modifiée, MinIO retiré) ; signatures et
  cachets chiffrés ; clôture d'une année réservée au DG et interdite sur l'année courante ; formats de numérotation par
  défaut proposés (ex. `FAC-2026-000001`), modifiables par l'établissement (répond en partie à la question 5).

## Vérifications du module 01 (10/12/2026)

- ✅ `pnpm lint`, `pnpm typecheck`, `pnpm test` (103 tests : shared 5, permissions 13, validation 8, database 17, API 60), `pnpm build`.
- ✅ Tests d'intégration sur PostgreSQL 17 local, avec le compte applicatif soumis à la RLS : isolation A/B, SQL brut bloqué,
  verrouillage, session expirée, 403, MFA, invitations, escalade, accès exceptionnel.
- ✅ Parcours réel sur l'application compilée (API + web) : redirection sans session, connexion du directeur, MFA imposé et
  configuré, accueil, journal d'audit, origine étrangère refusée, déconnexion.
- ⬜ Tests e2e Playwright (navigateurs non installés), Redis réel, SMTP (Mailpit absent : e-mails vérifiés par doublure en test).
- Décisions prises pendant le module : Directeur des études sensible (MFA) ; session 8 h d'inactivité, 7 jours au plus ;
  verrouillage 5/10/15 échecs ; le DG peut attribuer tous les rôles (exception à la règle d'escalade) ; accès exceptionnel
  immédiat (sans approbation préalable), en lecture seule, 8 h au plus, signalé et révocable.

## Vérifications du module 00 (10/12/2026)

- ✅ `pnpm build` (7/7), `pnpm typecheck` (12/12), `pnpm lint` (7/7), `pnpm test` (25 tests), Prettier.
- ✅ API compilée lancée sans base : `/api/v1/health/live` → 200, `/api/v1/health` → 503 avec le détail, 404 en français, refus de démarrer si la configuration est invalide.
- ✅ Web compilé : page d'accueil 200, affiche l'état réel de la plateforme (« Injoignable » sans API).
- ⬜ `docker compose up` : Docker absent du poste.
- ⬜ `/api/v1/health` → 200 avec PostgreSQL + Redis réels ; migrations ; e2e Playwright (navigateurs non installés).

## Vérifications du module 17 (12/12/2026)

- ✅ `pnpm lint` (7/7), `pnpm typecheck` (12/12), `pnpm test` : API 399 (dont 13 du module), shared 77, validation 20,
  database 17, permissions 14.
- ✅ e2e `portails.spec.ts` (écran 390 × 844) : 4 verts ; scénario 6 ignoré faute de résultat publié pour le compte de
  démonstration (couvert en intégration, module 13).
- ✅ Captures vérifiées : accueils étudiant, parent et enseignant sur téléphone, profil, accueil sur grand écran.
- Correctifs de tests rendus stables (base partagée entre fichiers en parallèle) : admissions, étudiants, communication.

## Vérifications du module 18 (12/12/2026)

- ✅ API compilée ; intégration reporting 15/15, règles 7/7, tableau de bord et paiements 25/25 ; premier passage du
  test de charge (`PERF=1`) vert.
- ✅ Web : typecheck et lint ; `next build` compile les pages (la copie `standalone` échoue sous Windows, sans effet
  sur l'image Docker Linux).
- ✅ Suite complète relancée le 13/12/2026 (434 tests de l'API verts).
- ⬜ e2e et nouvelle mesure du test de charge (disque C: presque plein : 5 Go libres).

## Vérifications du module 19 et des paiements déclarés (13/12/2026)

- ✅ `pnpm lint` (7/7), `pnpm typecheck` (12/12), `pnpm test` (12/12 ; API : 39 fichiers, dont 13 tests de la console
  et 10 des paiements déclarés).
- ✅ Migration `20261227100000_payment_declarations` appliquée sur les bases locales (développement et test).
- Migration `20261226100000_platform_audit` : le fichier avait été modifié après son application locale (colonne
  `entity_id` ajoutée) ; fonction réappliquée et empreinte alignée sur les bases locales, sans perte de données. En
  ligne, elle n'était pas encore déployée.
- ⬜ Écrans de la console et des paiements déclarés : vérification dans le navigateur et e2e.
- Plantages de la machine du 13/12 : un processus Node à ~32 Go (RAM saturée). `pnpm dev`, `typecheck` et `test`
  limitent désormais chaque processus Node à 4 Go (`scripts/with-memory-limit.mjs`).

## Prochaines tâches

0. **Demandes du 13/12/2026 (site public et console)** :
   - Super Admin : la console devient un vrai tableau de bord (graphiques, activité, état des services) ; `/` y mène directement. ✅ fait et vérifié à l'écran.
   - Annonces du bandeau du site public : ✅ gérées dans Communication › Bandeau du site (D-92) et lues en direct par le site. À vérifier en ligne : le slug de l'établissement réel doit être `iup-sante` (celui du site).
   - Refonte complète du site public selon le prototype du client (D-97) : ✅ validée par le client à l’écran et mise en ligne le 13/12/2026. Restent : pages légales (mentions, confidentialité) à fournir, photo du campus de Thiès et vraie signature du Directeur à recevoir.
   - Site public jugé « trop plat » : ✅ en-têtes refaits et effets ajoutés (apparitions, halos, survols, menu en verre, chiffres animés), vérifiés à l'écran sur ordinateur et mobile ; à faire valider par le client avant la mise en ligne.
   - Prix des formations : ✅ déjà repris de iupsante.sn (onglet « Frais ») ; la mensualité s'affiche maintenant sur les cartes et dans l'en-tête des fiches.
   - Traductions du site : ✅ FR / EN / Wolof sur les pages clés (D-96) ; **wolof à faire relire** par l'institut ; numéros WhatsApp à confirmer (Dakar 78 474 60 60, Thiès 78 768 18 18). Bouton WhatsApp et assistant guidé ✅. Propositions faites au client (calculateur de coût, suivi de candidature, témoignages d'anciens, dates clés, demande de visite, vraie lettre d'information, carte, brochures, paiement en ligne) : en attente de son choix.
   - Module 23 : RH ✅, infrastructures ✅ et anciens étudiants ✅ (API, écrans, tests, vérifiés à l'écran).
   - Carte d'étudiant (14/12/2026) : modèle IUP-Santé reçu (A6, verso = grille des paiements tamponnée) ; carte A6 sur fonds de l'établissement ✅ (D-99). **À faire en production** : déposer le recto et le verso vierges dans Paramètres de l'établissement. Prochaines étapes : maquette de la Licence SIO (S1 connu par le relevé PDF ; S2 à S6 : un relevé par semestre à recevoir) puis **import générique de l'historique des promotions** (Excel avec correspondance des colonnes enregistrée, par promotion ; exemple P2223LSIO-I : S1 à S6, attestations, diplômes).
   - Site remis au design d'iupsante.sn (D-98), barre du haut et méga-menus identiques à l'original : ✅ en ligne.
   - Admissions toute l'année (demande du client) : campagnes « en continu » sans date de clôture ✅. En production (compte de l'école) : année 2026-2027, diplômes, 8 formations et niveaux, pièces exigées, campagne « Admissions IUP-Santé 2026-2027 » publiée ; formulaire du site de nouveau visible ✅.
   - Relevés de la LSIO (15/12/2026) : intitulés des UE corrigés par fichier (D-102) ✅, S1 appliqué en production ; S2 à S6 à recevoir de l'école. Signature et cachet déposés (Papa NDIAYE, DFU) ✅. « Refaire » les relevés, attestations et diplômes avec le même numéro (D-103) ✅ ; le directeur des études peut révoquer. **À faire en production** : « Refaire » puis réimprimer les documents émis avant la signature. Intitulés absents des relevés refaits le 16/12/2026 : renommage bloqué par le verrou des résultats validés, corrigé (D-104), événement relancé en production ; refaire à nouveau les relevés S1.
   - Grilles tarifaires 2026-2027 des 8 formations créées en production (montants 2025-2026 du site, à confirmer) ✅ ; parts égales = mensualités égales (correctif finance) ✅. **Frais extra-scolaires** (tenue, reprographie, stages, vaccination, assurance des étrangers) : montants à obtenir de l'école, absents du site et du PDF d'inscription.
1. Vérifier à l'écran la console Super Admin et les paiements Mobile Money déclarés, puis les déployer ; renseigner les numéros marchands Wave / Orange Money d'IUP-Santé dans les modes de paiement. En parallèle : modèle de facture et tarifs d'IUP-Santé (question 15), clés Wave (question 6), fournisseur SMS (question 7).
2. Déploiement : **en ligne depuis le 12/12/2026** sur https://educore.sharay.tech (toutes les migrations appliquées, santé API/base/Redis « ok », Chromium et Carlito dans l'image pour les PDF ; déploiement automatique à chaque push sur `main`). Reste : sauvegarde des clés MFA et fichiers par le client, `create-super-admin`, SMTP.
3. Installer Redis et Mailpit sur un poste pour les vérifications restantes des modules 00 à 02 (Chromium pour Playwright est installé ; e2e : 6 tests verts, avec une relance contre les gels réseau locaux de Windows).
4. Obtenir les réponses aux questions ouvertes 1 à 4 : le règlement des études d'IUP-Santé (question 4) servira à régler les règles de notes en base, le moteur du module 04 accepte LMD et classique ; la règle se règle dans « Règles de calcul » et se vérifie avec le simulateur.

# Module 16 — Communication et notifications

Référence : PRD Module 16 ; prompt `docs/prompts/16-communication-notifications.md` ; décisions D-69 à D-74
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 16 ») ; permissions : `PERMISSIONS.md` §3.12.

## 1. Ce que fait le module

Menu **Communication** (`/communication`), visible de tout membre quand le module est activé. Onglets selon les
droits : Annonces, Messages, Modèles de messages, Journal des envois, Réglages. Préférences de notification dans
**Mon compte**. Cloche du header en temps réel.

### Notifications liées aux événements

| Événement (clé)                    | Déclencheur                                  | Destinataires                                  | Obligatoire |
| ---------------------------------- | -------------------------------------------- | ---------------------------------------------- | ----------- |
| `admissions.application_status`    | chaque étape visible d'un dossier            | le candidat (e-mail du dossier)                | oui         |
| `admissions.application_submitted` | dossier soumis                               | responsables des admissions (`review`)         | non         |
| `students.enrollment_created`      | inscription enregistrée                      | étudiant + tous ses parents/tuteurs            | oui         |
| `finance.payment_received`         | paiement enregistré (montant, reçu, solde)   | étudiant + tuteurs autorisés « finances »      | non         |
| `finance.payment_overdue`          | échéance dépassée (une fois)                 | étudiant + tuteurs autorisés « finances »      | oui         |
| `finance.payment_reminder`         | relance manuelle ou automatique (module 15)  | étudiant + tuteurs autorisés « finances »      | oui         |
| `grades.assessment_validated`      | notes d'une évaluation validées              | étudiants de la classe + tuteurs « résultats » | non         |
| `results.published`                | délibération publiée                         | étudiants concernés + tuteurs « résultats »    | non         |
| `attendance.absence_recorded`      | absence relevée à l'appel                    | étudiant + tuteurs « présences »               | non         |
| `attendance.threshold_reached`     | seuil d'absences atteint                     | étudiant + tuteurs « présences »               | oui         |
| `schedule.changed`                 | séance ajoutée, déplacée, annulée, remplacée | étudiants de la classe + enseignants concernés | non         |
| `documents.request_ready`          | demande de document validée                  | l'étudiant                                     | non         |
| `communication.announcement`       | annonce publiée                              | public de l'annonce                            | —           |
| `communication.message`            | nouveau message                              | autres participants                            | non         |

Un tuteur dont le lien n'autorise pas les finances ne reçoit jamais de message financier (D-72).

### Canaux (D-71)

- **Notification** dans EDUCORE (cloche, temps réel par SSE, D-74).
- **E-mail** (SMTP) : mise en page sobre (Calibri, bleu nuit), logo de l'établissement, signature, bouton
  « Ouvrir dans EDUCORE ».
- **SMS** : Orange Developer (SMS Sénégal). **WhatsApp** : API Cloud de Meta avec un modèle approuvé.
- Un canal sans clés est affiché « non configuré » dans Réglages ; ses envois sont « Non envoyés » avec la raison.

### File d'envoi (D-70)

Les envois externes sont mis en file dans la même transaction que l'événement (rien ne part si l'action est
annulée), puis envoyés par l'API : reprises à 1, 5, 15, 60 et 180 min, abandon après 6 tentatives ou sur une erreur
définitive. **Journal des envois** (`/communication/envois`) : filtres, détail, relance manuelle.

### Modèles de messages (`/communication/modeles`, D-69)

Pour chaque événement et chaque canal : activer ou non le canal, titre ou objet, texte, variables cliquables
(`{{prenom}}`, `{{montant}}`, `{{solde}}`…), aperçu avec des valeurs d'exemple, retour au modèle par défaut. Une
variable inconnue est refusée. La notification interne d'un événement obligatoire ne peut pas être désactivée.

### Préférences (Mon compte)

Un interrupteur par événement et par canal proposé ; les événements obligatoires sont verrouillés.

### Annonces (`/communication`)

- Reçues : liste avec non-lus, détail (marqué lu à l'ouverture).
- Publication : portée (établissement, campus, formation, classe), public (tout le monde, étudiants, parents,
  enseignants, personnel), canaux en plus de la notification. L'enseignant publie pour ses classes uniquement.
- Retrait avec motif ; l'annonce reste dans l'historique.

### Bandeau du site public (`/communication/bandeau-du-site`, D-92)

Annonces courtes qui défilent en haut du site public (texte, lien facultatif, période facultative, ordre, pause),
avec un aperçu fidèle au site. Le site les lit en direct par `GET /public/site/:slug/announcements` (seulement
celles affichées aujourd'hui). Permission `communication.site.manage` (Directeur général, scolarité). Migration
`20261228090000_site_announcements` (RLS, contraintes de longueur et de période, reprise des annonces du code).
Tests : `site-announcements.integration.spec.ts` (8).

### Messagerie (`/communication/messages`, D-73)

Conversations avec un ou plusieurs contacts autorisés, réponses, compteur de non-lus, notification aux participants.

## 2. Données

Tables : voir `docs/database/DATABASE.md` (Communication). Migration `20261222090000_communication` : RLS sur les
9 tables, contraintes (canal externe seulement dans la file, envoyé ⇔ date d'envoi, portée ⇔ cible, retrait ⇔ motif),
journal des envois et annonces non supprimables, messages en ajout seul, fonction de réservation de la file.

## 3. Configuration (`.env`)

| Variable                                                                                                                 | Rôle                                      |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `SMTP_*`, `MAIL_FROM`                                                                                                    | e-mail (déjà présents)                    |
| `SMS_PROVIDER=orange`, `ORANGE_SMS_CLIENT_ID`, `ORANGE_SMS_CLIENT_SECRET`, `ORANGE_SMS_SENDER`, `ORANGE_SMS_SENDER_NAME` | SMS Orange                                |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE`              | WhatsApp Business (modèle à un paramètre) |
| `NOTIFICATIONS_POLL_MS`                                                                                                  | cadence de la file (5000 ; 0 = arrêt)     |

## 4. Tests

- Unitaires : rendu des variables, SMS, numéros E.164 (`packages/shared`), choix des canaux, reprises, HTML
  (`communication.rules.spec.ts`).
- Intégration (`communication.integration.spec.ts`, PostgreSQL) : événement → notification + envoi en file ; tuteur
  sans droit « finances » exclu ; préférences respectées sauf événement obligatoire ; reprise après échec passager,
  abandon sur échec définitif, canal non configuré, relance manuelle ; modèle personnalisé, variable inconnue,
  aperçu, retour au défaut ; annonces ciblées et policy enseignant ; messagerie et contacts ; permissions ; isolation
  des établissements.
- e2e (`tests/e2e/specs/communication.spec.ts`) : annonce publiée puis retirée, modèle avec aperçu, journal,
  réglages, préférences.

## 5. Reste à faire

- Clés Orange SMS et WhatsApp Business, modèle WhatsApp approuvé par Meta (question 7).
- Liens des notifications vers le portail étudiant et parent (module 17).
- File BullMQ quand Redis sera déployé (D-70).

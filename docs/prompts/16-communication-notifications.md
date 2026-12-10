# Prompt 16 — Communication et notifications

Référence : PRD Module 14 et §11.

## À construire
1. **Centre de notifications** (`notifications`, `notification_templates`) : canaux interne, e-mail (SMTP), SMS et WhatsApp Business (API officielle). Interface `NotificationChannel` par canal dans `infrastructure/notifications`. Envoi asynchrone via BullMQ avec reprises et journal de livraison.
2. **Modèles** par événement et par canal, personnalisables par l'établissement : objet, contenu, signature, logo, variables (`{{prenom}}`, `{{montant}}`, `{{solde}}`…) avec la liste des variables disponibles affichée et un aperçu.
3. **Abonnement aux événements métier** déjà émis : `application.submitted`, `admission.accepted`, `enrollment.validated`, `payment.received`, `payment.overdue`, `grade.published`, `results.published`, `attendance.recorded`, `attendance.threshold_reached`, `schedule.changed`, `document.ready`. Destinataires calculés (étudiant, tuteurs autorisés, enseignants concernés).
4. **Préférences** par utilisateur et par canal. Les notifications obligatoires ne peuvent pas être désactivées.
5. **Annonces** (`announcements`) ciblées : établissement, campus, formation, classe.
6. **Messagerie** simple (`messages`) entre administration, enseignants et étudiants, selon les permissions.
7. La cloche du header (module 05) est branchée, avec mise à jour temps réel (SSE).

## Tests
Rendu des variables, destinataires corrects (un tuteur non autorisé ne reçoit pas les finances), reprises en cas d'échec, préférences respectées, isolation tenant.

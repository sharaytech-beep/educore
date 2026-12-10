**PRODUCT REQUIREMENTS DOCUMENT (PRD)**

**EDUCORE**

**Plateforme intégrée de gestion d'établissements universitaires et
professionnels**

**Version :** 1.0
**Statut :** Document de spécifications initiales
**Type de produit :** Application Web SaaS / ERP éducatif
**Cible :** Universités, instituts supérieurs, écoles professionnelles
et centres de formation
**Marché initial :** Sénégal et Afrique francophone
**Langue principale :** Français
**Devise par défaut :** FCFA (XOF)

**1. PRÉSENTATION DU PROJET**

**1.1. Vision du produit**

EDUCORE est une plateforme numérique centralisée permettant de
digitaliser, automatiser et optimiser l'ensemble des opérations
administratives, pédagogiques, financières et académiques d'un
établissement universitaire ou professionnel.

La plateforme doit permettre à un établissement de gérer son
fonctionnement quotidien depuis une interface unique.

Elle doit couvrir l'ensemble du parcours de l'apprenant :

-   Préinscription et candidature.

-   Admission et inscription administrative.

-   Inscription pédagogique.

-   Affectation aux formations et aux classes.

-   Gestion des cours et des emplois du temps.

-   Suivi des présences et absences.

-   Évaluations et examens.

-   Notes et bulletins.

-   Paiement des frais de scolarité.

-   Suivi du parcours académique.

-   Délivrance des attestations et diplômes.

-   Suivi de l'insertion professionnelle.

La solution doit être suffisamment flexible pour s'adapter à différents
systèmes d'enseignement sans nécessiter une refonte du logiciel.

**1.2. Problématique**

De nombreux établissements utilisent encore plusieurs outils
indépendants pour assurer leur gestion :

-   Excel pour les listes d'étudiants.

-   Word pour les attestations et documents administratifs.

-   Des logiciels de comptabilité indépendants.

-   WhatsApp pour communiquer avec les étudiants.

-   Des registres papier pour les présences.

-   Des tableaux manuels pour les notes.

-   Des outils séparés pour les inscriptions et les paiements.

Cette fragmentation entraîne des erreurs, des pertes d'informations,
des doublons et un manque de visibilité sur les activités de
l'établissement.

EDUCORE doit résoudre ces problèmes en centralisant les données et les
processus.

**1.3. Objectifs principaux**

1.  Centraliser les données de tous les étudiants.

2.  Automatiser les processus administratifs.

3.  Digitaliser le suivi pédagogique.

4.  Améliorer le recouvrement des frais de scolarité.

5.  Faciliter le travail des enseignants.

6.  Donner aux étudiants un espace personnel.

7.  Permettre aux parents ou tuteurs de suivre la scolarité.

8.  Produire des statistiques fiables en temps réel.

9.  Sécuriser les données et les documents.

10. Permettre à plusieurs établissements d'utiliser la plateforme
    indépendamment.

**2. CONCEPT ET ARCHITECTURE FONCTIONNELLE**

**2.1. Principe modulaire**

EDUCORE doit fonctionner selon une architecture modulaire.

Chaque module représente un domaine fonctionnel indépendant, mais
connecté aux autres modules par un socle commun.

Un établissement peut activer uniquement les fonctionnalités dont il a
besoin.

Exemple :

-   Une école professionnelle peut activer les inscriptions, la
    pédagogie, les examens et la facturation.

-   Un institut universitaire peut également activer les crédits, les
    unités d'enseignement, les semestres et les délibérations.

-   Une école de santé peut ajouter les stages hospitaliers, les
    terrains de stage et le suivi des compétences pratiques.

**2.2. Organisation des modules**

**SOCLE CENTRAL**

Obligatoire pour tous les établissements.

-   Gestion de l'établissement.

-   Gestion des utilisateurs.

-   Gestion des rôles et permissions.

-   Gestion des années académiques.

-   Gestion des campus.

-   Gestion des départements.

-   Gestion des filières.

-   Gestion des formations.

-   Gestion des paramètres généraux.

-   Journalisation des activités.

-   Gestion documentaire.

-   Notifications.

**MODULES MÉTIERS**

1.  Admissions et candidatures.

2.  Gestion des étudiants.

3.  Gestion académique et pédagogique.

4.  Gestion des enseignants.

5.  Gestion des emplois du temps.

6.  Gestion des présences.

7.  Gestion des évaluations et examens.

8.  Gestion des notes et délibérations.

9.  Gestion financière et comptabilité scolaire.

10. Gestion des stages et entreprises.

11. Gestion des bibliothèques.

12. Gestion des ressources humaines.

13. Gestion des infrastructures et équipements.

14. Communication et notifications.

15. Gestion des documents et diplômes.

16. Portail étudiant.

17. Portail enseignant.

18. Portail parent ou tuteur.

19. Reporting et statistiques.

20. Gestion des anciens étudiants (Alumni).

**3. UTILISATEURS ET GESTION DES ACCÈS**

La plateforme doit disposer d'un système RBAC (Role-Based Access
Control).

Chaque utilisateur possède un compte et des permissions spécifiques.

**3.1. Administrateur général de la plateforme (Super Admin)**

Il gère l'ensemble de l'environnement SaaS.

Permissions :

-   Créer et supprimer des établissements.

-   Activer ou désactiver des établissements.

-   Gérer les abonnements.

-   Définir les limites des offres.

-   Consulter les statistiques globales.

-   Gérer les modules disponibles.

-   Gérer les administrateurs des établissements.

-   Superviser la plateforme.

-   Consulter les journaux techniques et de sécurité.

Il ne doit pas avoir automatiquement accès au contenu confidentiel de
chaque établissement. Les accès exceptionnels doivent être encadrés et
journalisés.

**3.2. Directeur général / Administrateur d'établissement**

-   Accès au tableau de bord général.

-   Gestion de tous les services.

-   Consultation des statistiques.

-   Validation des opérations importantes.

-   Gestion des utilisateurs.

-   Consultation des rapports financiers et académiques.

-   Configuration de l'établissement.

**3.3. Directeur des études**

-   Gestion des formations.

-   Gestion des filières.

-   Gestion des classes.

-   Affectation des enseignants.

-   Organisation des examens.

-   Validation des résultats.

-   Suivi des performances académiques.

**3.4. Responsable de la scolarité**

-   Gestion des admissions.

-   Gestion des inscriptions.

-   Gestion des dossiers étudiants.

-   Production des documents administratifs.

-   Gestion des cartes étudiantes.

-   Gestion des transferts et réinscriptions.

**3.5. Comptable / Responsable financier**

-   Gestion des frais de scolarité.

-   Création des factures.

-   Enregistrement des paiements.

-   Gestion des échéanciers.

-   Suivi des impayés.

-   Gestion des remboursements.

-   Production des états financiers.

-   Clôture de caisse.

**3.6. Enseignant**

-   Consultation des classes attribuées.

-   Consultation des emplois du temps.

-   Saisie des présences.

-   Saisie des notes.

-   Publication des supports de cours.

-   Consultation des résultats.

-   Suivi des étudiants.

**3.7. Étudiant**

-   Consultation de son dossier.

-   Consultation de ses notes.

-   Consultation de ses absences.

-   Consultation de son emploi du temps.

-   Consultation de ses factures.

-   Téléchargement de ses documents.

-   Accès aux supports pédagogiques.

-   Réalisation des démarches administratives.

**3.8. Parent / Tuteur**

-   Consultation des informations autorisées.

-   Consultation des résultats.

-   Consultation des absences.

-   Consultation de la situation financière.

-   Réception des notifications.

**3.9. Autres profils**

Prévoir la création de rôles personnalisés :

-   Secrétaire.

-   Bibliothécaire.

-   Responsable des stages.

-   Responsable des examens.

-   Responsable des ressources humaines.

-   Responsable informatique.

-   Surveillant.

-   Responsable des admissions.

Les permissions doivent pouvoir être définies à plusieurs niveaux :
établissement, campus, département, classe et ressource.

**4. DESCRIPTION DÉTAILLÉE DES MODULES**

**MODULE 01 --- GESTION DE L'ÉTABLISSEMENT**

Ce module constitue le socle organisationnel.

**Fonctionnalités**

-   Création de l'établissement.

-   Nom officiel.

-   Logo.

-   Adresse.

-   Coordonnées.

-   Site internet.

-   Numéro de téléphone.

-   Adresse électronique.

-   Informations légales.

-   Devise.

-   Fuseau horaire.

-   Langue.

-   Configuration des documents.

-   Paramétrage des signatures.

-   Configuration des responsables.

**Gestion des campus**

Un établissement peut posséder plusieurs campus.

Chaque campus dispose de :

-   Son adresse.

-   Ses salles.

-   Ses départements.

-   Ses formations.

-   Ses responsables.

-   Ses équipements.

**Gestion des départements**

Exemples :

-   Département des sciences de la santé.

-   Département informatique.

-   Département gestion et administration.

-   Département sciences juridiques.

**Gestion des filières**

Une filière peut contenir plusieurs niveaux de formation.

Exemple :

Filière : Sciences infirmières.

-   Première année.

-   Deuxième année.

-   Troisième année.

**Gestion des années académiques**

Exemples :

-   2026-2027.

-   2027-2028.

Une année académique possède :

-   Une date de début.

-   Une date de fin.

-   Des périodes d'inscription.

-   Des semestres ou trimestres.

-   Des périodes d'examens.

-   Des périodes de vacances.

Prévoir la possibilité de clôturer une année académique sans perdre son
historique.

**MODULE 02 --- ADMISSIONS ET CANDIDATURES**

Ce module permet de gérer tout le processus d'admission.

**2.1. Gestion des campagnes d'admission**

L'administrateur peut créer plusieurs campagnes.

Exemple :

-   Admissions 2026-2027.

-   Session normale.

-   Session complémentaire.

Chaque campagne possède :

-   Un titre.

-   Une année académique.

-   Des formations concernées.

-   Une date d'ouverture.

-   Une date de clôture.

-   Des conditions d'admission.

-   Des frais de candidature.

-   Un statut.

**2.2. Formulaire de candidature en ligne**

Créer un formulaire public personnalisable.

Informations demandées :

**Informations personnelles**

-   Nom.

-   Prénom.

-   Date de naissance.

-   Lieu de naissance.

-   Sexe.

-   Nationalité.

-   Adresse.

-   Téléphone.

-   Email.

**Informations académiques**

-   Dernier diplôme obtenu.

-   Année d'obtention.

-   Établissement précédent.

-   Série ou spécialité.

-   Moyenne obtenue.

-   Formation souhaitée.

**Documents**

-   Photo d'identité.

-   Pièce d'identité.

-   Diplôme.

-   Relevés de notes.

-   Certificat de naissance.

-   Autres pièces obligatoires.

Les documents requis doivent être configurables par formation.

**2.3. Suivi des candidatures**

Statuts possibles :

-   Brouillon.

-   Soumise.

-   En attente de paiement.

-   En cours d'étude.

-   Dossier incomplet.

-   Présélectionnée.

-   Acceptée.

-   Refusée.

-   Liste d'attente.

-   Annulée.

**2.4. Gestion des commissions d'admission**

-   Affectation des dossiers aux évaluateurs.

-   Évaluation des candidatures.

-   Commentaires internes.

-   Décision d'admission.

-   Historique des décisions.

-   Validation finale.

**2.5. Génération automatique**

-   Accusé de réception.

-   Convocation.

-   Lettre d'admission.

-   Lettre de refus.

-   Liste des candidats admis.

**2.6. Transformation en étudiant**

Une candidature acceptée doit pouvoir être convertie en dossier étudiant
sans ressaisir les informations.

Un numéro étudiant unique est généré automatiquement.

**MODULE 03 --- GESTION DES ÉTUDIANTS**

Ce module constitue le référentiel central des apprenants.

**3.1. Dossier étudiant**

Chaque étudiant dispose d'un dossier numérique unique.

Informations :

-   Matricule.

-   Identité complète.

-   Photo.

-   Date et lieu de naissance.

-   Nationalité.

-   Adresse.

-   Téléphone.

-   Email.

-   Personne à contacter en urgence.

-   Parent ou tuteur.

-   Informations académiques.

-   Formation.

-   Niveau.

-   Classe.

-   Année d'admission.

-   Statut de scolarité.

**3.2. Gestion des inscriptions**

Types :

-   Première inscription.

-   Réinscription.

-   Inscription exceptionnelle.

-   Transfert.

-   Changement de filière.

-   Suspension.

-   Réintégration.

Chaque inscription doit être rattachée à :

-   Une année académique.

-   Une formation.

-   Un niveau.

-   Une classe ou cohorte.

-   Un statut administratif.

**3.3. Gestion des statuts**

-   Actif.

-   En attente.

-   Suspendu.

-   Abandonné.

-   Diplômé.

-   Exclu.

-   Transféré.

**3.4. Gestion des documents étudiants**

-   Pièce d'identité.

-   Diplômes.

-   Relevés de notes.

-   Contrat de formation.

-   Attestations.

-   Certificats.

-   Photos.

-   Justificatifs.

**3.5. Carte étudiant**

Génération automatique d'une carte avec :

-   Logo de l'établissement.

-   Photo.

-   Nom et prénom.

-   Matricule.

-   Formation.

-   Niveau.

-   Année académique.

-   QR Code de vérification.

-   Date de validité.

**3.6. Import et export**

-   Import Excel.

-   Import CSV.

-   Export Excel.

-   Export PDF.

-   Impression de listes.

-   Détection des doublons.

**MODULE 04 --- GESTION ACADÉMIQUE ET PÉDAGOGIQUE**

C'est l'un des modules les plus importants.

Le système doit supporter plusieurs modèles pédagogiques.

**4.1. Types de formations**

-   Formation universitaire.

-   Formation professionnelle.

-   Formation continue.

-   Formation diplômante.

-   Formation certifiante.

-   Formation courte.

-   Formation en alternance.

**4.2. Structures académiques**

Permettre de configurer :

-   Cycle.

-   Diplôme.

-   Filière.

-   Spécialité.

-   Niveau.

-   Classe.

-   Semestre.

-   Trimestre.

-   Unité d'enseignement (UE).

-   Matière.

-   Module.

-   Volume horaire.

-   Crédits.

**4.3. Gestion des diplômes**

Exemples :

-   BTS.

-   Licence.

-   Master.

-   Doctorat.

-   Diplôme universitaire.

-   Diplôme professionnel.

-   Certificat de qualification.

Ne pas imposer une structure unique à tous les diplômes.

**4.4. Système LMD**

Prévoir la gestion des :

-   Semestres.

-   Unités d'enseignement.

-   Éléments constitutifs.

-   Crédits ECTS.

-   Coefficients.

-   Moyennes pondérées.

-   Compensation.

-   Validation des semestres.

-   Validation des années.

-   Capitalisation des crédits.

Les règles doivent être configurables par établissement et par
formation.

**4.5. Gestion des matières**

Chaque matière possède :

-   Code.

-   Intitulé.

-   Description.

-   Volume horaire.

-   Coefficient.

-   Crédits.

-   Enseignant responsable.

-   Type de cours.

-   Formation concernée.

-   Niveau concerné.

Types de cours :

-   Cours magistral.

-   Travaux dirigés.

-   Travaux pratiques.

-   Stage.

-   Projet.

-   Séminaire.

**4.6. Affectation pédagogique**

Permettre d'affecter :

-   Une matière à une formation.

-   Une matière à un niveau.

-   Un enseignant à une matière.

-   Un enseignant à une classe.

-   Une salle à une séance.

**MODULE 05 --- GESTION DES ENSEIGNANTS**

**Fonctionnalités**

-   Création des profils enseignants.

-   Informations personnelles.

-   Coordonnées.

-   Spécialités.

-   Diplômes.

-   Expériences professionnelles.

-   Contrats.

-   Statuts.

-   Disponibilités.

-   Affectations pédagogiques.

**Gestion des interventions**

-   Matières enseignées.

-   Classes concernées.

-   Volume horaire.

-   Heures réalisées.

-   Heures restantes.

-   Heures supplémentaires.

**Gestion des rémunérations pédagogiques**

Prévoir :

-   Taux horaire.

-   Nombre d'heures réalisées.

-   Calcul des vacations.

-   Validation des heures.

-   Historique des paiements.

**MODULE 06 --- EMPLOI DU TEMPS ET PLANIFICATION**

**Fonctionnalités**

-   Création des emplois du temps.

-   Affectation des cours.

-   Gestion des salles.

-   Gestion des enseignants.

-   Gestion des classes.

-   Gestion des périodes.

**Vue calendrier**

Prévoir plusieurs affichages :

-   Par classe.

-   Par étudiant.

-   Par enseignant.

-   Par salle.

-   Par formation.

**Contrôle des conflits**

Le système doit empêcher ou signaler :

-   Deux cours dans une même salle au même moment.

-   Deux cours attribués au même enseignant simultanément.

-   Deux cours dans une même classe simultanément.

-   Une salle dépassant sa capacité.

-   Un enseignant indisponible.

**Gestion des modifications**

Chaque modification doit pouvoir déclencher une notification aux
personnes concernées.

**MODULE 07 --- PRÉSENCES ET ABSENCES**

**Fonctionnalités**

-   Enregistrement des présences.

-   Enregistrement des absences.

-   Retards.

-   Absences justifiées.

-   Absences non justifiées.

-   Gestion des justificatifs.

-   Historique individuel.

-   Statistiques par classe.

-   Statistiques par matière.

**Modes de pointage**

-   Pointage manuel par enseignant.

-   Pointage par QR Code.

-   Pointage par interface de surveillance.

-   Intégration future de terminaux biométriques.

**Alertes**

-   Absence répétée.

-   Taux d'absentéisme élevé.

-   Absence non justifiée.

-   Retards fréquents.

Le système doit permettre de définir des seuils par formation.

**MODULE 08 --- EXAMENS, ÉVALUATIONS ET NOTES**

**8.1. Types d'évaluations**

-   Devoir.

-   Interrogation.

-   Examen.

-   Travaux pratiques.

-   Exposé.

-   Projet.

-   Contrôle continu.

-   Évaluation de stage.

**8.2. Gestion des examens**

-   Création d'une session.

-   Affectation des matières.

-   Planification.

-   Affectation des salles.

-   Affectation des surveillants.

-   Listes des candidats.

-   Feuilles d'émargement.

**8.3. Saisie des notes**

L'enseignant peut saisir les notes des étudiants de ses classes.

Informations :

-   Étudiant.

-   Matière.

-   Type d'évaluation.

-   Note.

-   Barème.

-   Coefficient.

-   Commentaire.

Le système doit gérer :

-   Notes sur 10.

-   Notes sur 20.

-   Notes sur 100.

-   Pourcentages.

-   Évaluations non numériques.

**8.4. Calcul des moyennes**

Les règles doivent être configurables.

Exemple :

Moyenne matière :

(Note devoir × coefficient + note examen × coefficient) / somme des
coefficients.

Moyenne générale :

Somme des moyennes pondérées / somme des coefficients.

Ne jamais coder définitivement les règles de calcul dans l'application.

**8.5. Délibérations**

Workflow :

1.  Saisie des notes.

2.  Vérification des notes.

3.  Clôture de la saisie.

4.  Calcul automatique des moyennes.

5.  Préparation des résultats.

6.  Réunion de délibération.

7.  Décision du jury.

8.  Validation officielle.

9.  Publication des résultats.

Les décisions possibles :

-   Admis.

-   Admis avec mention.

-   Ajourné.

-   Redoublement.

-   Rattrapage.

-   Validation conditionnelle.

Les décisions définitives doivent être historisées et verrouillées après
validation.

**8.6. Documents générés**

-   Bulletin de notes.

-   Relevé de notes.

-   Procès-verbal.

-   Liste des admis.

-   Liste des ajournés.

-   Attestation de réussite.

**MODULE 09 --- GESTION FINANCIÈRE ET SCOLARITÉ**

Ce module doit permettre un suivi complet des finances liées à la
scolarité.

**9.1. Configuration des frais**

Créer des grilles tarifaires par :

-   Formation.

-   Niveau.

-   Année académique.

-   Catégorie d'étudiant.

-   Type d'inscription.

Exemples :

-   Frais de dossier.

-   Frais d'inscription.

-   Frais de scolarité.

-   Frais d'examen.

-   Frais de stage.

-   Frais de soutenance.

-   Frais de diplôme.

**9.2. Facturation**

Génération automatique des factures.

Chaque facture contient :

-   Numéro.

-   Étudiant.

-   Formation.

-   Année académique.

-   Libellé.

-   Montant.

-   Date d'émission.

-   Date d'échéance.

-   Statut.

**9.3. Paiements**

Modes de paiement :

-   Espèces.

-   Virement bancaire.

-   Chèque.

-   Wave.

-   Orange Money.

-   Free Money.

-   Autre moyen configurable.

**9.4. Paiements échelonnés**

Possibilité de définir :

-   Paiement intégral.

-   Paiement en deux tranches.

-   Paiement en trois tranches.

-   Échéancier personnalisé.

**9.5. Gestion des remises**

-   Bourses.

-   Réductions.

-   Remises commerciales.

-   Exonérations.

-   Prises en charge par entreprise.

-   Prises en charge par organisme.

Toute remise doit être justifiée et validée selon les permissions.

**9.6. Gestion des impayés**

-   Liste des étudiants débiteurs.

-   Montants dus.

-   Dates d'échéance.

-   Retards.

-   Historique des relances.

-   Relances automatiques.

-   Notifications aux étudiants et tuteurs.

**9.7. Gestion de caisse**

-   Ouverture de caisse.

-   Enregistrement des recettes.

-   Enregistrement des dépenses autorisées.

-   Clôture.

-   Écart de caisse.

-   Journal de caisse.

**9.8. Tableaux financiers**

-   Recettes quotidiennes.

-   Recettes mensuelles.

-   Recettes annuelles.

-   Total des factures.

-   Total encaissé.

-   Total restant dû.

-   Taux de recouvrement.

-   Répartition des paiements.

-   Situation financière par étudiant.

-   Situation financière par formation.

**9.9. Sécurité financière**

-   Aucun paiement ne doit être supprimé définitivement.

-   Toute annulation doit être justifiée.

-   Les remboursements doivent être tracés.

-   Chaque transaction doit posséder une référence unique.

-   Les opérations financières doivent être historisées.

Les intégrations avec les opérateurs de paiement doivent être réalisées
via leurs API officielles et confirmées côté serveur par des mécanismes
sécurisés.

**MODULE 10 --- STAGES ET INSERTION PROFESSIONNELLE**

Particulièrement important pour les écoles professionnelles et les
établissements de santé.

**Gestion des entreprises partenaires**

-   Nom.

-   Adresse.

-   Secteur d'activité.

-   Responsable.

-   Contact.

-   Convention de partenariat.

**Gestion des stages**

-   Étudiant.

-   Entreprise d'accueil.

-   Lieu de stage.

-   Date de début.

-   Date de fin.

-   Encadreur.

-   Tuteur professionnel.

-   Objectifs.

-   Statut.

**Suivi**

-   Convention de stage.

-   Fiche de présence.

-   Rapport de stage.

-   Évaluation du tuteur.

-   Évaluation de l'enseignant.

-   Note finale.

**Fonctionnalités avancées**

-   Gestion des offres de stage.

-   Affectation des étudiants.

-   Suivi des stages en cours.

-   Alertes de fin de stage.

-   Gestion des soutenances.

**MODULE 11 --- BIBLIOTHÈQUE ET RESSOURCES PÉDAGOGIQUES**

**Gestion de la bibliothèque**

-   Catalogue des livres.

-   Auteurs.

-   Éditeurs.

-   Catégories.

-   ISBN.

-   Nombre d'exemplaires.

-   Localisation.

**Gestion des emprunts**

-   Emprunt.

-   Retour.

-   Retard.

-   Pénalités.

-   Historique.

**Bibliothèque numérique**

-   PDF.

-   Supports de cours.

-   Vidéos.

-   Documents pédagogiques.

-   Ressources externes.

Gestion des droits d'accès selon les formations et les utilisateurs.

**MODULE 12 --- RESSOURCES HUMAINES**

**Fonctionnalités**

-   Gestion des employés.

-   Gestion des contrats.

-   Gestion des postes.

-   Gestion des départements.

-   Gestion des congés.

-   Gestion des absences.

-   Gestion des dossiers RH.

-   Gestion des rémunérations.

Prévoir une intégration possible avec un logiciel de paie externe.

La comptabilité salariale complète peut être un module complémentaire.

**MODULE 13 --- GESTION DES INFRASTRUCTURES ET ÉQUIPEMENTS**

**Gestion des infrastructures**

-   Bâtiments.

-   Étages.

-   Salles.

-   Amphithéâtres.

-   Laboratoires.

-   Bibliothèques.

-   Espaces informatiques.

**Gestion des équipements**

-   Ordinateurs.

-   Vidéoprojecteurs.

-   Mobilier.

-   Matériel médical.

-   Équipements de laboratoire.

**Fonctionnalités**

-   Inventaire.

-   Attribution.

-   État du matériel.

-   Maintenance.

-   Historique des interventions.

-   Signalement des incidents.

**MODULE 14 --- COMMUNICATION ET NOTIFICATIONS**

Créer un centre de communication intégré.

**Canaux**

-   Notifications internes.

-   Email.

-   SMS.

-   WhatsApp via API officielle.

**Événements déclencheurs**

-   Nouvelle candidature.

-   Admission.

-   Inscription validée.

-   Paiement reçu.

-   Paiement en retard.

-   Nouvelle note.

-   Résultat publié.

-   Absence enregistrée.

-   Changement d'emploi du temps.

-   Document disponible.

**Modèles de messages**

L'administrateur peut personnaliser :

-   Objet.

-   Contenu.

-   Signature.

-   Logo.

-   Variables dynamiques.

Exemple :

Bonjour {{prenom}}, votre paiement de {{montant}} FCFA a bien été
enregistré. Votre nouveau solde est de {{solde}} FCFA.

**MODULE 15 --- GESTION DOCUMENTAIRE**

Créer un générateur de documents administratifs.

**Documents disponibles**

-   Certificat de scolarité.

-   Attestation d'inscription.

-   Attestation de réussite.

-   Relevé de notes.

-   Bulletin.

-   Carte étudiant.

-   Convocation.

-   Lettre d'admission.

-   Convention de stage.

-   Certificat de fin de formation.

-   Diplôme.

-   Reçu de paiement.

-   Facture.

**Personnalisation**

Chaque établissement peut :

-   Ajouter son logo.

-   Définir son en-tête.

-   Ajouter ses signatures.

-   Configurer ses cachets.

-   Personnaliser ses modèles.

-   Configurer la numérotation.

**Vérification**

Chaque document officiel peut posséder :

-   Un numéro unique.

-   Un QR Code.

-   Une URL de vérification publique.

-   Une date de génération.

La vérification doit permettre de confirmer l'authenticité sans exposer
les données confidentielles du titulaire.

**MODULE 16 --- PORTAIL ÉTUDIANT**

Créer un espace personnel responsive accessible sur ordinateur, tablette
et smartphone.

**Tableau de bord**

Afficher :

-   Bonjour, prénom.

-   Formation.

-   Niveau.

-   Année académique.

-   Prochains cours.

-   Dernières notes.

-   Nombre d'absences.

-   Situation financière.

-   Notifications.

**Menu**

1.  Mon profil.

2.  Mon dossier.

3.  Mon inscription.

4.  Mon emploi du temps.

5.  Mes cours.

6.  Mes notes.

7.  Mes absences.

8.  Mes examens.

9.  Mes paiements.

10. Mes factures.

11. Mes documents.

12. Mes stages.

13. Messagerie.

14. Paramètres.

**Actions**

-   Télécharger un bulletin.

-   Télécharger une facture.

-   Télécharger un reçu.

-   Soumettre un document.

-   Effectuer une demande administrative.

-   Consulter ses résultats.

-   Consulter son historique.

**MODULE 17 --- PORTAIL ENSEIGNANT**

**Tableau de bord**

-   Classes attribuées.

-   Matières enseignées.

-   Cours du jour.

-   Prochains examens.

-   Notes à saisir.

-   Présences à compléter.

**Actions**

-   Consulter les étudiants.

-   Faire l'appel.

-   Saisir les notes.

-   Publier les supports.

-   Consulter les emplois du temps.

-   Télécharger les listes de classe.

-   Consulter les résultats autorisés.

**MODULE 18 --- PORTAIL PARENT / TUTEUR**

Un parent peut être associé à un ou plusieurs étudiants.

Fonctionnalités :

-   Consultation des résultats.

-   Consultation des absences.

-   Consultation des retards.

-   Consultation des factures.

-   Consultation des paiements.

-   Réception des alertes.

-   Téléchargement des documents autorisés.

Les étudiants majeurs doivent pouvoir bénéficier de règles de
confidentialité adaptées, selon les dispositions légales et les
autorisations applicables.

**MODULE 19 --- STATISTIQUES ET REPORTING**

Créer un tableau de bord décisionnel.

**Indicateurs administratifs**

-   Nombre total d'étudiants.

-   Nouveaux étudiants.

-   Étudiants actifs.

-   Étudiants diplômés.

-   Nombre de candidatures.

-   Taux d'admission.

-   Répartition par filière.

-   Répartition par niveau.

-   Répartition par sexe.

**Indicateurs pédagogiques**

-   Taux de réussite.

-   Taux d'échec.

-   Moyenne par classe.

-   Moyenne par matière.

-   Taux de présence.

-   Taux d'abandon.

-   Taux de validation des semestres.

**Indicateurs financiers**

-   Chiffre d'affaires scolaire.

-   Montant encaissé.

-   Montant restant dû.

-   Taux de recouvrement.

-   Répartition des recettes.

-   Évolution mensuelle.

**Visualisations**

-   Graphiques.

-   Diagrammes.

-   Courbes d'évolution.

-   Comparatifs annuels.

-   Tableaux exportables.

Tous les indicateurs doivent respecter les permissions d'accès.

**MODULE 20 --- ALUMNI ET ANCIENS ÉTUDIANTS**

Créer un espace dédié aux anciens étudiants.

Fonctionnalités :

-   Annuaire des diplômés.

-   Historique des formations.

-   Année d'obtention du diplôme.

-   Situation professionnelle déclarative.

-   Entreprise actuelle.

-   Poste occupé.

-   Offres d'emploi.

-   Offres de stage.

-   Réseau d'anciens.

-   Statistiques d'insertion.

Les informations professionnelles doivent être communiquées
volontairement par les anciens étudiants.

**5. TABLEAU DE BORD PRINCIPAL**

Le tableau de bord doit être adapté au rôle de l'utilisateur.

Pour le directeur :

**Indicateurs principaux :**

-   Effectif total.

-   Étudiants nouvellement inscrits.

-   Candidatures en attente.

-   Taux de réussite.

-   Recettes du mois.

-   Impayés.

-   Taux de recouvrement.

**Graphiques :**

-   Évolution des inscriptions.

-   Répartition des étudiants par formation.

-   Recettes mensuelles.

-   Résultats académiques.

-   Répartition des étudiants par niveau.

**Activités récentes :**

-   Nouveaux étudiants.

-   Derniers paiements.

-   Dernières admissions.

-   Dernières opérations administratives.

Le tableau de bord doit être personnalisable selon les permissions.

**6. ARCHITECTURE TECHNIQUE**

**6.1. Architecture recommandée**

Construire une application web moderne basée sur :

**Frontend**

-   Next.js.

-   React.

-   TypeScript.

-   Tailwind CSS.

-   Bibliothèque de composants accessible et réutilisable.

-   Recharts pour les graphiques.

**Backend**

-   API REST structurée.

-   TypeScript.

-   Services métier séparés.

-   Validation stricte des données.

-   Gestion des permissions côté serveur.

**Base de données**

-   PostgreSQL.

-   Prisma ORM ou équivalent.

-   Migrations versionnées.

**Authentification**

-   Authentification sécurisée.

-   Gestion des sessions.

-   Réinitialisation de mot de passe.

-   Vérification d'email.

-   Gestion des rôles et permissions.

-   Authentification multifacteur pour les profils sensibles.

**Stockage**

-   Stockage objet compatible S3.

-   Documents administratifs.

-   Photos.

-   Pièces justificatives.

-   Supports pédagogiques.

**Déploiement**

-   Application conteneurisée.

-   Environnements développement, test et production.

-   Variables d'environnement.

-   Sauvegardes automatisées.

L'architecture doit rester indépendante du fournisseur d'hébergement.

**6.2. Organisation du projet**

Privilégier une architecture modulaire de type Modular Monolith pour la
première version.

Chaque module possède :

-   Ses propres services.

-   Ses propres règles métier.

-   Ses propres validations.

-   Ses propres permissions.

-   Ses propres tests.

-   Ses propres interfaces.

Les modules communiquent par des contrats explicites et des événements
métier.

Éviter les dépendances circulaires.

Ne pas commencer par des microservices : cette complexité n'est pas
nécessaire pour la première version.

**6.3. Architecture multi-établissements (Multi-Tenant)**

La plateforme doit pouvoir accueillir plusieurs établissements.

Chaque établissement possède :

-   Ses utilisateurs.

-   Ses étudiants.

-   Ses formations.

-   Ses données financières.

-   Ses enseignants.

-   Ses documents.

-   Ses paramètres.

-   Ses modules activés.

Chaque donnée métier doit être rattachée à un établissement.

La séparation des données doit être garantie au niveau des API et de la
base de données.

Mettre en place des politiques de sécurité PostgreSQL (Row Level
Security) lorsque pertinentes, en complément des contrôles serveur.

Aucune donnée d'un établissement ne doit être accessible depuis le
compte d'un autre établissement.

**6.4. Gestion des modules**

Créer un registre central des modules.

Chaque module possède :

-   Un identifiant.

-   Un nom.

-   Une description.

-   Une version.

-   Un statut.

-   Ses dépendances.

-   Ses permissions.

-   Ses fonctionnalités.

Un module peut être :

-   Disponible.

-   Activé.

-   Désactivé.

-   En maintenance.

L'activation doit être gérée par établissement.

La désactivation d'un module ne doit jamais supprimer les données
historiques.

**6.5. Gestion des abonnements SaaS**

Prévoir trois offres initiales :

**STARTER**

-   Gestion des étudiants.

-   Inscriptions.

-   Formations.

-   Enseignants.

-   Notes.

-   Paiements.

**PRO**

-   Tous les modules Starter.

-   Portail étudiant.

-   Portail enseignant.

-   Examens.

-   Documents automatisés.

-   Statistiques.

-   Notifications.

**ENTERPRISE**

-   Tous les modules.

-   Multi-campus.

-   Gestion RH.

-   Bibliothèque.

-   Stages.

-   Reporting avancé.

-   Intégrations personnalisées.

Les limites et fonctionnalités des offres doivent être administrables
depuis le Super Admin.

Prévoir la possibilité d'ajouter des modules payants à la carte.

**7. MODÈLE DE DONNÉES**

Les principales entités à prévoir dans PostgreSQL :

**Organisation**

-   institutions

-   campuses

-   departments

-   academic_years

-   academic_periods

-   classrooms

-   rooms

**Utilisateurs**

-   users

-   roles

-   permissions

-   role_permissions

-   user_roles

-   user_institutions

-   user_sessions

**Étudiants**

-   students

-   student_guardians

-   student_documents

-   student_enrollments

-   student_status_history

-   student_transfers

**Admissions**

-   admission_campaigns

-   applications

-   application_documents

-   application_reviews

-   admission_decisions

**Pédagogie**

-   programs

-   degrees

-   specializations

-   levels

-   classes

-   subjects

-   teaching_units

-   course_components

-   program_subjects

-   teaching_assignments

**Enseignants**

-   teachers

-   teacher_documents

-   teacher_contracts

-   teacher_availability

**Planification**

-   schedules

-   schedule_sessions

-   room_bookings

**Présences**

-   attendance_sessions

-   attendance_records

-   absence_justifications

**Évaluations**

-   exam_sessions

-   assessments

-   exam_candidates

-   grades

-   grade_scales

-   deliberations

-   deliberation_results

**Finances**

-   fee_structures

-   fee_items

-   invoices

-   invoice_lines

-   payments

-   payment_allocations

-   payment_methods

-   discounts

-   scholarships

-   refunds

-   cash_registers

-   cash_transactions

**Stages**

-   partner_companies

-   internships

-   internship_supervisors

-   internship_evaluations

-   internship_documents

**Bibliothèque**

-   books

-   book_copies

-   loans

-   library_categories

**Ressources humaines**

-   employees

-   employee_contracts

-   leave_requests

-   payroll_records

**Documents**

-   document_templates

-   generated_documents

-   document_verifications

**Communication**

-   notifications

-   notification_templates

-   messages

-   announcements

**SaaS**

-   subscriptions

-   subscription_plans

-   modules

-   institution_modules

-   module_dependencies

-   subscription_payments

**Système**

-   audit_logs

-   system_settings

-   files

-   activity_logs

Toutes les tables métier doivent comporter les champs d'identification
et d'audit nécessaires, notamment les dates de création et de
modification.

Prévoir les clés étrangères, index, contraintes d'unicité et règles de
suppression adaptées.

Ne jamais supprimer en cascade les données financières ou les
historiques académiques officiels.

**8. RÈGLES MÉTIER IMPORTANTES**

1.  Un étudiant ne peut avoir qu'un seul dossier principal par
    établissement, mais peut avoir plusieurs inscriptions historiques.

2.  Un étudiant peut changer de formation tout en conservant son
    historique.

3.  Une inscription doit obligatoirement être liée à une année
    académique.

4.  Les paiements doivent être rattachés à des factures ou à des
    créances identifiées.

5.  Le cumul des paiements affectés ne doit pas dépasser le montant
    restant dû.

6.  Une facture payée ne peut pas être modifiée sans procédure de
    correction.

7.  Une note validée doit être verrouillée.

8.  Toute correction de note doit être tracée.

9.  Les décisions de jury doivent être historisées.

10. Les documents officiels doivent être vérifiables.

11. Les enseignants ne peuvent accéder qu'aux classes et matières qui
    leur sont attribuées.

12. Un parent ne peut consulter que les informations auxquelles il est
    autorisé.

13. Les étudiants ne peuvent modifier que leurs informations
    personnelles autorisées.

14. Les modules désactivés doivent conserver leurs données.

15. Les opérations sensibles doivent être journalisées.

Les règles de validation académique doivent être paramétrables par
diplôme, formation et année académique.

**9. DESIGN UI/UX**

**9.1. Direction artistique**

Créer une interface professionnelle, moderne, sobre et élégante.

Le logiciel doit donner l'impression d'utiliser un véritable ERP
professionnel.

**Palette recommandée**

-   Bleu nuit : #142B4A

-   Bleu principal : #2563EB

-   Bleu clair : #EFF6FF

-   Blanc : #FFFFFF

-   Gris clair : #F3F5F9

-   Gris texte : #64748B

-   Vert validation : #16A34A

-   Orange attention : #F59E0B

-   Rouge erreur : #DC2626

**Typographie**

-   Inter ou équivalent.

-   Hiérarchie typographique claire.

-   Lisibilité optimale.

-   Espacements généreux.

**9.2. Structure de l'interface**

**Sidebar gauche**

-   Logo EDUCORE.

-   Tableau de bord.

-   Admissions.

-   Étudiants.

-   Pédagogie.

-   Enseignants.

-   Emplois du temps.

-   Présences.

-   Examens.

-   Finances.

-   Stages.

-   Bibliothèque.

-   Ressources humaines.

-   Documents.

-   Communication.

-   Rapports.

-   Paramètres.

Les menus doivent être générés dynamiquement selon les modules activés
et les permissions de l'utilisateur.

**Header**

-   Sélecteur d'établissement et de campus si autorisé.

-   Sélecteur d'année académique.

-   Barre de recherche globale.

-   Notifications.

-   Profil utilisateur.

**Zone principale**

-   Cartes KPI.

-   Tableaux.

-   Filtres.

-   Graphiques.

-   Actions rapides.

-   Formulaires.

**9.3. Expérience utilisateur**

-   Interface responsive.

-   Navigation intuitive.

-   Chargement rapide.

-   Recherche globale.

-   Pagination des tableaux.

-   Filtres avancés.

-   Tri.

-   Export Excel et PDF.

-   Confirmations pour les opérations sensibles.

-   Notifications de réussite et d'erreur.

-   États vides explicites.

-   Gestion des erreurs compréhensible.

Les formulaires complexes doivent être organisés en étapes.

Éviter de surcharger les pages.

**10. SÉCURITÉ ET PROTECTION DES DONNÉES**

La sécurité est une exigence fondamentale.

**Authentification**

-   Mots de passe hachés avec un algorithme robuste.

-   Sessions sécurisées.

-   Expiration des sessions.

-   Protection contre les tentatives répétées.

-   Réinitialisation sécurisée.

**Autorisations**

-   Vérification côté serveur.

-   Permissions par module.

-   Permissions par établissement.

-   Permissions par ressource.

-   Isolation multi-tenant.

**Données**

-   Chiffrement des communications HTTPS.

-   Protection des documents privés.

-   URLs temporaires pour les téléchargements.

-   Sauvegardes quotidiennes.

-   Historique des opérations.

-   Journalisation des actions sensibles.

**Conformité**

Prévoir une architecture compatible avec les exigences applicables au
Sénégal, notamment la loi n° 2008-12 sur la protection des données à
caractère personnel et les obligations auprès de la Commission de
Protection des Données Personnelles (CDP).

Prévoir :

-   Politique de conservation.

-   Gestion des droits d'accès.

-   Gestion des consentements lorsque requis.

-   Export des données.

-   Procédures de rectification.

-   Procédures de suppression lorsque légalement autorisée.

**11. INTÉGRATIONS EXTERNES**

L'application doit prévoir une architecture permettant de connecter des
services tiers.

**Paiements**

-   Wave.

-   Orange Money.

-   Free Money.

-   Banques.

-   Passerelles de paiement.

**Communication**

-   SMTP.

-   Gmail ou services email compatibles.

-   SMS.

-   WhatsApp Business API.

**Documents**

-   Génération PDF.

-   Génération Excel.

-   Signature électronique via un fournisseur compatible.

**Identité**

-   QR Code.

-   Vérification de documents.

-   Systèmes de contrôle d'accès.

**Intelligence artificielle --- évolution future**

Prévoir la possibilité d'intégrer une couche IA permettant :

-   L'assistance administrative.

-   L'analyse des performances académiques.

-   La génération de rapports.

-   L'assistance aux étudiants.

-   La recherche documentaire.

-   L'analyse des risques de décrochage.

Les décisions officielles de notation, d'admission et de sanction
doivent rester sous contrôle humain.

**12. FONCTIONNALITÉS SPÉCIFIQUES AUX ÉCOLES DE SANTÉ**

Prévoir une extension métier indépendante.

Cette extension doit pouvoir être activée par les établissements
concernés.

**Gestion des formations sanitaires**

-   Infirmier.

-   Sage-femme.

-   Aide-soignant.

-   Technicien de laboratoire.

-   Kinésithérapeute.

-   Manipulateur en électroradiologie.

-   Autres spécialités.

**Gestion des stages hospitaliers**

-   Hôpitaux partenaires.

-   Centres de santé.

-   Services hospitaliers.

-   Affectation des étudiants.

-   Rotation des stages.

-   Encadrement.

-   Présences.

-   Compétences pratiques.

**Carnet de stage numérique**

-   Compétences à acquérir.

-   Actes autorisés à observer ou réaliser sous supervision.

-   Évaluations.

-   Validation des compétences.

-   Commentaires de l'encadreur.

Ne pas intégrer de données médicales personnelles de patients dans le
dossier pédagogique étudiant, sauf besoin réglementaire clairement
établi et avec des garanties spécifiques.

**13. EXIGENCES DE PERFORMANCE**

La plateforme doit respecter les objectifs suivants :

-   Temps de chargement initial cible inférieur à 3 secondes dans des
    conditions réseau normales.

-   Pagination côté serveur.

-   Recherche optimisée.

-   Gestion efficace des fichiers volumineux.

-   Indexation des données fréquemment recherchées.

-   Traitement asynchrone des notifications et générations documentaires
    lourdes.

-   Architecture permettant une montée en charge progressive.

Prévoir des tests avec plusieurs milliers d'étudiants et des volumes
importants d'opérations financières.

**14. MVP --- VERSION INITIALE**

Ne pas développer les 20 modules simultanément.

La première version doit fournir un produit utilisable et cohérent.

**Phase 1 : Socle et administration**

-   Authentification.

-   Gestion des établissements.

-   Gestion des utilisateurs.

-   Gestion des rôles.

-   Gestion des années académiques.

-   Gestion des formations.

-   Gestion des niveaux et classes.

-   Tableau de bord.

**Phase 2 : Admissions et scolarité**

-   Candidatures.

-   Gestion des admissions.

-   Dossiers étudiants.

-   Inscriptions.

-   Réinscriptions.

-   Documents administratifs.

-   Cartes étudiantes.

**Phase 3 : Pédagogie**

-   Gestion des enseignants.

-   Gestion des matières.

-   Affectations.

-   Emplois du temps.

-   Présences.

-   Examens.

-   Notes.

-   Bulletins.

-   Délibérations.

**Phase 4 : Finances**

-   Frais de scolarité.

-   Facturation.

-   Paiements.

-   Échéanciers.

-   Impayés.

-   Reçus.

-   Tableaux financiers.

**Phase 5 : Portails**

-   Portail étudiant.

-   Portail enseignant.

-   Portail parent.

-   Notifications.

**Phase 6 : Extensions**

-   Stages.

-   Bibliothèque.

-   Ressources humaines.

-   Équipements.

-   Alumni.

-   IA.

-   Intégrations avancées.

**15. CRITÈRES D'ACCEPTATION**

Le produit ne sera considéré comme fonctionnel que si les scénarios
suivants sont opérationnels.

**Scénario 1 : Admission**

Un candidat remplit un formulaire en ligne, transmet ses documents,
reçoit une confirmation, puis son dossier est examiné.

Après acceptation, il est converti en étudiant sans ressaisie.

**Scénario 2 : Inscription**

Le service de scolarité inscrit un étudiant dans une formation et une
classe pour une année académique.

Le système génère son matricule et son dossier.

**Scénario 3 : Paiement**

Le comptable crée une facture de 500 000 FCFA.

L'étudiant règle 200 000 FCFA.

Le système doit afficher :

-   Montant facturé : 500 000 FCFA.

-   Montant payé : 200 000 FCFA.

-   Solde : 300 000 FCFA.

Un reçu est généré automatiquement.

**Scénario 4 : Présence**

L'enseignant ouvre son cours et effectue l'appel.

Les absences sont enregistrées dans les dossiers étudiants.

**Scénario 5 : Notes**

L'enseignant saisit les notes.

Le système calcule les moyennes selon les règles configurées.

Après validation, les résultats sont publiés.

**Scénario 6 : Bulletin**

L'étudiant consulte son espace personnel et télécharge son bulletin
officiel en PDF.

**Scénario 7 : Multi-établissements**

Deux établissements utilisent la plateforme.

Un utilisateur du premier établissement ne peut en aucun cas consulter
les données du second.

**Scénario 8 : Gestion des modules**

Un administrateur désactive le module Bibliothèque.

Les autres modules continuent de fonctionner et les données de la
bibliothèque sont conservées.

**16. DIRECTIVES DE DÉVELOPPEMENT POUR CLAUDE CODE**

Cette partie constitue une instruction importante pour la réalisation du
projet.

Tu dois agir comme un architecte logiciel senior, un développeur
full-stack expérimenté et un expert en conception d'ERP éducatifs.

Tu dois construire EDUCORE en respectant rigoureusement les exigences de
ce PRD.

**16.1. Règles fondamentales**

1.  Ne pas développer toute l'application dans un seul fichier.

2.  Ne pas mélanger les composants frontend et les règles métier.

3.  Utiliser une architecture modulaire.

4.  Réutiliser les composants.

5.  Centraliser les validations.

6.  Centraliser les permissions.

7.  Respecter les relations de la base de données.

8.  Prévoir les erreurs et les cas limites.

9.  Écrire des tests.

10. Documenter les fonctionnalités importantes.

11. Ne jamais utiliser de données fictives comme données de production.

12. Ne pas simuler une fonctionnalité qui n'est pas réellement
    connectée à son backend.

13. Ne jamais contourner les permissions pour faciliter le
    développement.

14. Ne jamais exposer les clés secrètes côté client.

15. Ne jamais supprimer des données académiques ou financières sans
    procédure contrôlée.

**16.2. Méthode de travail obligatoire**

Avant de commencer le développement :

**Étape 1 : Analyse**

-   Analyser intégralement le PRD.

-   Identifier les dépendances.

-   Identifier les entités métier.

-   Définir les rôles.

-   Définir les permissions.

-   Identifier les risques techniques.

**Étape 2 : Architecture**

-   Définir l'architecture globale.

-   Définir l'organisation des dossiers.

-   Définir le schéma de base de données.

-   Définir les API.

-   Définir les contrats entre modules.

-   Définir le système de sécurité.

**Étape 3 : Planification**

-   Décomposer le projet en phases.

-   Définir les tâches.

-   Identifier les dépendances.

-   Définir les tests d'acceptation.

**Étape 4 : Développement**

-   Développer progressivement.

-   Valider chaque module.

-   Tester les interactions entre modules.

-   Documenter les changements.

**Étape 5 : Validation**

-   Effectuer des tests fonctionnels.

-   Effectuer des tests de sécurité.

-   Vérifier les permissions.

-   Vérifier l'isolation multi-tenant.

-   Vérifier les calculs financiers.

-   Vérifier les calculs académiques.

-   Vérifier les exports PDF et Excel.

**16.3. Organisation du code**

Organiser le projet selon une structure modulaire similaire à :

educore/

│

├── apps/

│ ├── web/

│ └── api/

│

├── packages/

│ ├── ui/

│ ├── database/

│ ├── auth/

│ ├── permissions/

│ ├── shared/

│ └── validation/

│

├── modules/

│ ├── institution/

│ ├── admissions/

│ ├── students/

│ ├── academics/

│ ├── teachers/

│ ├── schedules/

│ ├── attendance/

│ ├── examinations/

│ ├── finance/

│ ├── internships/

│ ├── library/

│ ├── hr/

│ ├── documents/

│ ├── communication/

│ ├── reporting/

│ └── alumni/

│

├── infrastructure/

│ ├── storage/

│ ├── notifications/

│ └── integrations/

│

├── tests/

│ ├── unit/

│ ├── integration/

│ └── e2e/

│

├── docs/

│ ├── architecture/

│ ├── database/

│ ├── api/

│ └── modules/

│

└── README.md

Cette structure est indicative. L'organisation finale doit être
cohérente avec le framework retenu et les contraintes du déploiement.

**16.4. Documentation obligatoire**

Créer et maintenir :

-   README.md

-   ARCHITECTURE.md

-   DATABASE.md

-   API.md

-   PERMISSIONS.md

-   MODULES.md

-   DEPLOYMENT.md

-   CHANGELOG.md

-   ROADMAP.md

Créer également un fichier PROJECT_STATUS.md indiquant :

-   Modules terminés.

-   Modules en développement.

-   Modules non commencés.

-   Bugs connus.

-   Tests réussis.

-   Prochaines tâches.

Ce fichier doit être mis à jour à chaque étape importante afin de
permettre de reprendre le développement dans une nouvelle session Claude
Code.

**16.5. Gestion des erreurs**

Chaque module doit disposer :

-   D'une validation des données.

-   D'une gestion des erreurs.

-   D'une journalisation.

-   De tests.

-   De messages compréhensibles.

Les opérations financières et académiques critiques doivent être
transactionnelles.

**16.6. Interdiction de livrer des fonctionnalités fictives**

Un bouton doit réaliser une véritable action.

Un formulaire doit enregistrer réellement les informations.

Un tableau de bord doit afficher des données issues de la base de
données.

Une facture doit être liée à une vraie opération financière.

Un bulletin doit être généré à partir des notes réellement enregistrées.

Ne pas considérer une page visuellement terminée comme une
fonctionnalité terminée.

**17. LIVRABLES ATTENDUS**

À la fin du développement, fournir :

1.  Le code source complet.

2.  La base de données structurée.

3.  Les migrations.

4.  Les interfaces administratives.

5.  Le portail étudiant.

6.  Le portail enseignant.

7.  Le portail parent.

8.  Le système d'authentification.

9.  Le système de permissions.

10. Les modules fonctionnels.

11. Les tests.

12. La documentation technique.

13. Les instructions de déploiement.

14. Un compte Super Admin initial créé de manière sécurisée.

15. Une procédure de sauvegarde et de restauration.

**18. OBJECTIF FINAL**

EDUCORE doit devenir une véritable plateforme de gestion éducative
capable de remplacer plusieurs outils administratifs et pédagogiques
indépendants.

L'expérience utilisateur doit être professionnelle, moderne et
intuitive.

L'architecture doit permettre l'ajout de nouvelles fonctionnalités
sans remettre en cause les modules déjà développés.

Le système doit pouvoir évoluer d'un établissement de quelques
centaines d'étudiants vers un réseau de plusieurs établissements
accueillant des dizaines de milliers d'apprenants.

**PRINCIPE DIRECTEUR : Construire un ERP éducatif modulaire, sécurisé,
évolutif et réellement opérationnel, et non une simple interface de
démonstration.**

# Prompt 06 — Admissions et candidatures

Référence : PRD Module 02. **Scénario d'acceptation 1.**

## À construire
1. **Campagnes** (`admission_campaigns`) : titre, année, formations concernées, dates d'ouverture et de clôture, conditions, frais de candidature, statut.
2. **Pièces requises configurables par formation** (`required_documents` : libellé, obligatoire, formats acceptés, taille maximale).
3. **Formulaire public de candidature** (`/candidater/[slugEtablissement]`) : en étapes (identité, parcours académique, formation souhaitée, pièces, récapitulatif), avec brouillon enregistrable. Le candidat crée un compte léger (e-mail vérifié) pour suivre son dossier. Upload sécurisé (type, taille, antivirus optionnel prévu dans l'interface du service de stockage). Protection anti-spam : limite de débit et honeypot.
4. **Statuts** (`applications`) selon le PRD §2.3, avec une machine à états explicite (transitions autorisées uniquement). Historique de chaque transition.
5. **Commission** : affectation des dossiers aux évaluateurs, grille d'évaluation, commentaires internes (jamais visibles du candidat), décision, validation finale par une personne habilitée.
6. **Documents générés** : accusé de réception, convocation, lettre d'admission, lettre de refus, liste des admis. Utilise un générateur PDF provisoire. Le moteur complet arrive au module 08 : prévois une interface `DocumentGenerator` pour pouvoir le remplacer.
7. **Frais de candidature** : statut « en attente de paiement ». Le paiement réel sera branché au module 15 ; pour l'instant, saisie manuelle de confirmation par un agent habilité, tracée.
8. **Conversion en étudiant** : action « Convertir en étudiant ». Elle émet l'événement `admission.accepted`, consommé par le module 07, qui crée le dossier et génère le matricule. Elle copie identité, documents et parcours **sans ressaisie**, et est idempotente (impossible de convertir deux fois).

Comme le module 07 n'existe pas encore, crée ici l'événement et un test qui vérifie son contenu. Le consommateur sera branché au module 07.

## Tests
Machine à états, campagne clôturée → candidature refusée, pièces obligatoires, idempotence de la conversion, confidentialité des commentaires, isolation tenant, e2e du parcours candidat.

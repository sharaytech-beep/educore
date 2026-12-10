# Prompt 08 — Moteur de documents, cartes étudiantes, vérification

Référence : PRD Module 15 et §3.5.

## À construire
1. **Modèles** (`document_templates`) : type (certificat de scolarité, attestation d'inscription, relevé, bulletin, carte, lettre d'admission, reçu, facture, diplôme…), HTML et CSS avec des variables (`{{student.firstName}}`), en-tête et pied de page de l'établissement, logo, signataires et cachet (module 02), format A4 ou carte CR80. Modèles par défaut fournis, personnalisables par l'établissement, avec aperçu.
2. **Génération** : rendu HTML → PDF côté serveur (Playwright/Chromium), dans une file BullMQ pour les lots. Le fichier est stocké sur S3, et une ligne est créée dans `generated_documents` (numéro unique, type, titulaire, données figées au moment de la génération, hash SHA-256 du PDF, auteur, date).
3. **Vérification publique** : QR code → `/verifier/[code]`. La page affiche seulement le type, l'établissement, la date, la validité et le nom partiellement masqué. **Aucune donnée confidentielle.** Le code est aléatoire et non devinable. Un document peut être révoqué avec un motif.
4. **Cartes étudiantes** : génération unitaire et en lot (par classe), planche imprimable, QR de vérification, date de validité.
5. **Demandes de documents** : un étudiant ou un agent demande un document, un agent habilité valide, le document est généré et l'étudiant notifié (la notification sera branchée au module 16).
6. Remplace le générateur provisoire du module 06 par ce moteur.

## Tests
Hash stable, code de vérification unique et non énumérable (limite de débit sur `/verifier`), document révoqué affiché comme invalide, aucune fuite de données sur la page publique, isolation tenant.

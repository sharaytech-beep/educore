# Prompt 02 — Établissement, campus, départements, années académiques

Référence : PRD Module 01.

## À construire
1. **Établissement** : compléter `institutions` (nom officiel, logo, adresse, coordonnées, site, informations légales, devise, fuseau, langue). Écran de paramètres en étapes. Upload du logo vers S3 (MinIO) via le service de stockage commun `infrastructure/storage` : URLs signées, contrôle du type et de la taille.
2. **Signataires et responsables** : table `institution_signatories` (nom, fonction, image de signature, cachet). Ils seront utilisés par le moteur de documents au module 08.
3. **Campus** (`campuses`) : adresse, responsables. **Départements** (`departments`) rattachés à un campus.
4. **Salles** (`rooms`) : campus, bâtiment, nom, type (amphi, salle, labo…), capacité. Nécessaire pour les emplois du temps.
5. **Années académiques** (`academic_years`) : dates, statut (préparation, ouverte, clôturée). **Périodes** (`academic_periods`) : semestres ou trimestres, périodes d'inscription, d'examens et de vacances. Une seule année « courante » par établissement. La clôture d'une année la passe en lecture seule sans rien supprimer.
6. **Numérotation** : table `numbering_sequences` (type, préfixe, format, compteur, réinitialisation annuelle), avec un service transactionnel sans doublon possible en accès concurrent. Il servira aux matricules, factures, reçus et documents.
7. **Header** : le sélecteur d'année académique est persistant et transmis à l'API.

## Règles
- Pas de chevauchement de dates entre deux années d'un même établissement, et des périodes incluses dans leur année.
- La suppression d'un campus, d'un département ou d'une année est interdite s'il y a des données liées : on archive à la place.

## Tests
Validations de dates, unicité de l'année courante, concurrence sur la numérotation (100 appels parallèles → 100 numéros uniques), isolation tenant, permissions.

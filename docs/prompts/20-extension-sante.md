# Prompt 20 — Extension santé : stages hospitaliers et carnet de compétences

Référence : PRD §12. Extension indépendante, activable par établissement via le registre des modules. Elle s'appuie sur le module Stages (prompt 21) : si le prompt 21 n'est pas encore fait, construis d'abord le socle commun des stages (`partner_companies`, `internships`, superviseurs) en le plaçant dans le module `internships`, puis l'extension par-dessus.

## À construire
1. **Formations sanitaires** : préconfigurations (infirmier, sage-femme, aide-soignant, technicien de laboratoire, kinésithérapeute, manipulateur en électroradiologie) sous forme de **modèles de maquette** importables dans la structure académique (module 04).
2. **Terrains de stage** : hôpitaux, centres de santé, services hospitaliers, capacité d'accueil par service et par période, encadreurs.
3. **Rotations** : planification des rotations d'une promotion sur plusieurs services, avec détection des dépassements de capacité. Affectation automatique proposée, ajustable manuellement.
4. **Présences en stage** (réutiliser le module 11 si possible).
5. **Carnet de stage numérique** : référentiel de compétences par formation et par niveau ; actes à observer ou à réaliser sous supervision ; l'étudiant déclare, l'encadreur valide ou commente ; évaluations ; progression visuelle ; export PDF du carnet.
6. **Accès encadreur hospitalier** : compte externe limité à ses stagiaires.
7. **Aucune donnée de patient** dans le carnet : champs texte libres limités et avertissement visible. Ne pas créer de champ identifiant un patient.

## Tests
Capacité des services, droits de l'encadreur externe limités à ses stagiaires, validation des compétences tracée, désactivation de l'extension sans perte de données.

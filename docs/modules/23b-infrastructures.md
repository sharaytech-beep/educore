# Module 23b — Infrastructures et équipements

Référence : PRD module 13 (infrastructures) ; prompt `docs/prompts/21-23-extensions.md` ; décision D-94
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 23b ») ; permissions : `PERMISSIONS.md`
(`facilities.*`, inchangées).

## 1. Ce que fait le module

- **Bâtiments** (Établissement › Bâtiments et salles, module 02) : bâtiments par campus avec nombre de niveaux,
  archivage, suppression refusée tant qu'ils ont des salles. Chaque **salle** se rattache à un bâtiment du même campus
  et à un **étage** (sous-sol, rez-de-chaussée, 1er étage…). L'ancienne colonne texte « bâtiment » des salles a été
  reprise : un bâtiment créé par nom distinct, salles reliées (migration).
- **Vue d'ensemble** (`/infrastructures`) : matériel inventorié et valeur d'achat, matériel en réparation ou hors
  service, incidents à traiter (dont urgents), interventions planifiées (dont en retard) et coût de l'année, garanties
  qui finissent dans les 60 jours, matériel par catégorie, bâtiments avec leurs salles et leur matériel.
- **Matériel** (`/infrastructures/materiel`) : inventaire avec numéro `INV-00001` attribué par la numérotation de
  l'établissement, catégorie, marque, modèle, numéro de série, campus et salle (ou réserve), personne à qui il est
  attribué, état physique, achat (date, prix en FCFA entiers, fournisseur), fin de garantie. Recherche, filtres, tri,
  export Excel. Formulaire en deux étapes.
- **Fiche du matériel** : **historique** en ajout seul (entrée à l'inventaire, déplacement, attribution, changement
  d'état, incident, intervention), interventions et incidents liés. **Réforme** avec date et motif : le matériel sort
  de l'inventaire actif, ne se modifie plus, et reste consultable.
- **Maintenance** (`/infrastructures/maintenance`) : interventions préventives ou correctives sur un matériel ou une
  salle, prestataire, coût. Une intervention corrective met le matériel « en réparation » ; sa clôture (réalisée avec
  date, coût et compte rendu, ou annulée) le remet en service ou le déclare hors service. Filtre « en retard ».
- **Incidents** :
  - **Signaler un incident** (`/incidents`, menu « Mon espace ») pour tout membre du personnel qui a
    `facilities.incident.report` : salle, matériel de la salle, priorité, description, photo facultative (chiffrée,
    servie par l'API). La logistique est prévenue (événement `facilities.incident_reported`, notification et e-mail
    modifiables au module 16, groupe « Logistique »). « Mes signalements » montre le statut et la réponse.
  - **Traitement** (`/infrastructures/incidents`) : prise en charge, priorité, planification d'une intervention liée
    (l'incident passe « en cours »), clôture « résolu » ou « sans suite » avec une réponse obligatoire, envoyée au
    déclarant (`facilities.incident_closed`, obligatoire). Un incident clos ne se rouvre pas.
  - Un déclarant ne voit que ses propres signalements ; un autre membre reçoit 404.

## 2. Permissions

| Permission                    | Direction | Directeur des études | Scolarité | Comptable | Enseignant |
| ----------------------------- | --------- | -------------------- | --------- | --------- | ---------- |
| `facilities.equipment.manage` | ✅        |                      |           |           |            |
| `facilities.incident.report`  | ✅        | ✅                   | ✅        | ✅        | ✅         |

Les bâtiments utilisent les permissions des salles : lecture `institution.settings.read`, gestion
`institution.room.manage`. Les permissions ont été ajoutées aux établissements existants par la migration.

## 3. Données

`buildings`, `equipment`, `equipment_events`, `maintenance_jobs`, `incidents` (toutes avec `institution_id` et RLS),
colonnes `building_id` et `floor` sur `rooms`. Contraintes : nom de bâtiment unique par campus (sans casse), 1 à 100
niveaux, étage −5 à 100, numéro d'inventaire unique, montants entiers ≥ 0, réformé ⇔ date de réforme, intervention sur
un matériel ou une salle, réalisée ⇔ date de réalisation, résolu ou sans suite ⇔ date de clôture. Migration
`20261228120000_facilities`. Numérotation : type `equipment_tag` (`INV-{SEQ:5}`).

## 4. Tests

- Intégration (`facilities.integration.spec.ts`, 14 tests) : bâtiments (nom en double, renommage reporté sur les
  salles, suppression refusée avec des salles, bâtiment d'un autre campus ou d'un autre établissement), inventaire
  numéroté, prix décimal refusé, salle d'un autre campus, historique des déplacements et attributions, tableau de
  bord, filtres, export, intervention corrective (en réparation puis remise en service, coût de l'année), cible
  obligatoire, choix du formulaire pour un enseignant (sans comptes ni inventaire), signalement avec notification à la
  logistique, lieu obligatoire, « mes signalements », enseignant sans droit de traitement, étudiant refusé, résolution
  avec réponse obligatoire et notification au déclarant, incident clos non modifiable, réforme, **isolation A/B
  (404)**, module désactivé (données conservées), sans session (401).
- Vérifié à l'écran (13/12/2026) : bâtiment et salle au 2e étage, matériel en deux étapes, signalement par un
  enseignant, intervention planifiée depuis l'incident puis réalisée, résolution, notifications reçues, fiche et
  historique, vue d'ensemble.

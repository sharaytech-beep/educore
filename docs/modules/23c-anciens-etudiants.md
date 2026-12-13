# Module 23c — Anciens étudiants

Référence : PRD module 23 (alumni) ; prompt `docs/prompts/21-23-extensions.md` ; décision D-95
(`docs/architecture/DECISIONS.md`) ; routes : `API.md` (« Module 23c ») ; permissions : `PERMISSIONS.md`
(`alumni.*`).

## 1. Ce que fait le module

- **Vue d'ensemble** (`/anciens`, menu « Anciens étudiants ») : diplômés enregistrés, dossiers à diplômer, profils
  remplis et part dans l'annuaire, offres publiées ; rappel du fonctionnement.
- **À diplômer** (`/anciens/a-diplomer`, scolarité) : admis de la dernière délibération annuelle publiée au niveau le
  plus élevé de chaque formation (le rattrapage prime sur la session normale), plus les dossiers passés « diplômé » à
  la main. Groupés par formation et promotion, cochés par défaut ; un dossier suspendu, exclu ou abandonné est bloqué.
  La confirmation passe le dossier « diplômé », clôt ses inscriptions en cours et crée la fiche d'ancien (programme,
  promotion, mention, délibération d'origine).
- **Diplômés** (`/anciens/diplomes`) : registre filtrable (formation, promotion, origine), export Excel, correction des
  coordonnées et de la mention. **Import** des promotions d'avant EDUCORE (modèle Excel : nom, prénoms, formation par
  code ou intitulé, année, mention, matricule, e-mail, téléphone ; doublons ignorés, erreurs listées par ligne). Seules
  les fiches importées se suppriment.
- **Offres** (`/anciens/offres`) : offres d'emploi et de stage de l'établissement (brouillon → publiée → close), pour
  tous les anciens ou ceux d'une formation, date limite, contact ou lien pour postuler (https). La publication prévient
  les anciens qui l'acceptent (`alumni.offer_published`, groupe « Anciens étudiants » du module 16).
- **Annuaire** (`/anciens/annuaire`) : anciens qui ont accepté d'y figurer, recherche (nom, employeur, poste, secteur,
  ville) et filtres.
- **Insertion** (`/anciens/statistiques`) : par formation et promotion, diplômés, réponses, répartition des situations
  et taux d'insertion (en poste ou à son compte, parmi les répondants) ; détail masqué sous 5 réponses ; export Excel.
- **Espace anciens** du portail étudiant (`/etudiant/anciens`, onglet « Anciens » quand le dossier est diplômé) :
  ses diplômes ; profil facultatif (situation, employeur, poste, secteur, ville, pays, profil en ligne, présentation)
  enregistré seulement avec la case de consentement (loi n° 2008-12) ; choix de figurer dans l'annuaire et de recevoir
  les offres ; **retrait du consentement** qui efface tout. Offres publiées pour lui ; annuaire consultable seulement
  s'il y figure lui-même.

## 2. Permissions

| Permission                   | Direction | Directeur des études | Scolarité | Étudiant             |
| ---------------------------- | --------- | -------------------- | --------- | -------------------- |
| `alumni.graduate.manage`     | ✅        |                      | ✅        |                      |
| `alumni.offer.manage`        | ✅        | ✅                   | ✅        |                      |
| `alumni.stats.read`          | ✅        | ✅                   |           |                      |
| `alumni.directory.read`      | ✅        | ✅                   |           | ✅ (s'il y figure)   |
| `alumni.profile.update_self` |           |                      |           | ✅ (s'il est ancien) |

Les permissions ont été ajoutées aux établissements existants par la migration.

## 3. Données

`alumni_records`, `alumni_profiles`, `alumni_job_offers` (avec `institution_id` et RLS). Contraintes : une fiche par
étudiant et formation, promotion 1950 à 2200, aucune donnée professionnelle ni choix sans date de consentement,
brouillon ⇔ pas de date de publication. Les fiches et offres sont en suppression logique. Migration
`20261228130000_alumni`.

## 4. Tests

- Unitaires (`alumni.rules.spec.ts`, 5 tests) : regroupement par formation et promotion, masquage sous le seuil,
  totaux, taux d'insertion, normalisation des noms.
- Intégration (`alumni.integration.spec.ts`, 13 tests) : candidats (rattrapage, dossier diplômé à la main, dossier
  bloqué, L1 exclue), confirmation (dossiers diplômés, inscriptions closes, deuxième confirmation ignorée), droits,
  `NOT_ALUMNI`, consentement obligatoire, annuaire réciproque, publication avec notification, retrait qui efface,
  statistiques masquées, import (créés, doublons, erreur par ligne), suppression réservée aux fiches importées,
  **isolation A/B (404)**, module désactivé (données conservées), sans session (401).
- Vérifié à l'écran (13/12/2026) : vue d'ensemble, liste à diplômer (7 admis de la démo), registre, offre créée puis
  publiée ; côté étudiante : diplôme, profil refusé sans employeur ni consentement, profil enregistré, annuaire refusé
  puis visible, offre reçue, retrait du consentement, affichage mobile.

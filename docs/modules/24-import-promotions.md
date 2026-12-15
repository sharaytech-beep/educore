# Import d'une promotion (historique) — conception

Statut : analyse, enregistrement, attestations de réussite, diplômes et export Excel faits le 15/12/2026.

**Étape 1 — analyse** (`/deliberations/import`, permission `deliberations.history.import`, DG et DE) : dépôt du
classeur, correspondance proposée (`detectMapping`) puis modifiable, maquette déduite des notes, anomalies et
comparaison avec le recalcul du moteur (`history-import.analysis.ts`, fonction pure). Rien n'est enregistré.
Sur le fichier P2223LSIO-I avec la règle vérifiée : 5 496 notes d'UE sur 5 496, 827 moyennes et décisions de semestre
sur 827, 412 années sur 413 (un arrondi à 0,005), une anomalie (23/20). Tests : `history-import.analysis.spec.ts`
(unitaires) et `history-import.integration.spec.ts` (API, isolation 404, permission 403).

**Étape 2 — enregistrement** (même écran, carte « Enregistrer la promotion » ; `POST /history-imports/run`,
`history-import.commit.ts`). Réglages : formation, président du jury, et pour chaque année du cursus l'année
académique, le niveau, le code et le nom de la classe. L'écran appelle l'API étape par étape, année après année ;
le fichier est renvoyé et relu à chaque appel (rien n'est conservé). Chaque étape est rejouable sans doublon :

1. **Classe et maquette** : la règle qui s'applique à la formation cette année doit être celle de l'analyse
   (sinon `RULE_MISMATCH`) ; classe retrouvée par son code ou créée ; maquette sans parcours retrouvée ou créée ; UE
   (crédits, coefficient déduits) et lignes d'EC (poids déduit ; matière du catalogue retrouvée par son code, sinon
   créée avec le code pour intitulé) ajoutées si absentes. Un écart avec une maquette existante est signalé, la
   maquette est conservée.
2. **Étudiants** : retrouvés par matricule ou créés **avec le matricule du fichier** (date, lieu de naissance et
   sexe lus dans la ligne d'identité) ; inscription active dans la classe, marquée « Import d'une promotion », sans
   l'événement `students.enrollment_created` (donc ni facture ni notification). Un étudiant déjà inscrit ailleurs
   cette année-là, ou dont le dossier est clos, est signalé et ignoré.
3. **Notes** (`GradesHistoryService`) : une évaluation validée par EC et composante de matière, par UE et composante
   d'UE, et une évaluation de rattrapage par UE (session de rattrapage close créée pour l'import) ; notes
   verrouillées ; un seul audit `grades.assessment.imported` ; pas d'événement `grades.assessment_validated` (pas de
   notification aux étudiants).
4. **Délibérations** : une par semestre et une pour l'année (session « rattrapage » si le fichier en contient),
   calculées par le moteur avec la règle de la formation, jury (président saisi, séance au dernier jour de l'année),
   décisions proposées reprises, puis validées. Une délibération qui ne peut avancer est signalée et l'import s'arrête.
5. **Clôture** : les inscriptions importées passent à « terminée » une fois toutes les délibérations validées.

Test : `history-import.run.integration.spec.ts` (deux semestres, rattrapage, rejeu sans doublon, moyennes
identiques au fichier, aucune facture, permission 403 et isolation 404). Décision D-100.

**Étape 3 — attestations de réussite** (délibération annuelle validée de la dernière année, carte « Attestations de
réussite de la promotion » ; `GET` et `POST /deliberations/:id/attestations`, permission `deliberations.deliberation.manage`).
Les admis sont classés par **moyenne de cursus** : moyenne simple des moyennes de semestre de la formation, une par
niveau et période (`deliberation-cursus.ts` ; pour un semestre redoublé, l'année la plus récente ; dans une année, la
session de rattrapage). La mention est celle de la moyenne de cursus (seuils des réglages des délibérations). Si des
semestres manquent dans EDUCORE, l'attestation garde la moyenne et la mention de l'année (signalé à l'écran).
L'établissement coche les étudiants ; les numéros sont « préfixe + rang sur 3 chiffres » (préfixe proposé
`AA` + années + code de la formation + `_A`, ex. `AA2425LSIO-I_A001`, comme le fichier d'IUP-Santé) ou ceux de la
numérotation des documents. Une attestation déjà émise garde son numéro ; un numéro déjà pris est refusé
(`NUMBER_TAKEN`). Les attestations choisies sortent dans un seul PDF, chacune au registre avec son QR. L'attestation
individuelle (bouton du tableau de délibération) prend aussi la moyenne et la mention de cursus. Tests :
`deliberation-cursus.spec.ts`, `history-import.run.integration.spec.ts`.

**Étape 4 — diplômes** (même délibération, carte « Diplômes de la promotion », affichée seulement quand la classe est
au **dernier niveau** de la formation ; `GET` et `POST /deliberations/:id/diplomas`, même permission). Même liste et
même classement que les attestations, numéros propres au diplôme (préfixe proposé `…_D`, ex. `AA2425LSIO-I_D001`) :
le numéro d'attestation ne vaut pas pour le diplôme. Refus `NOT_FINAL_LEVEL` avant le dernier niveau, `NOT_YEAR` sur
une délibération de semestre. Modèle `deliberations.diploma` en **A4 paysage** (nouveau format `A4L`), modifiable dans
les modèles de documents : intitulé du diplôme en capitales, formation et option, titulaire, naissance, matricule,
mention de cursus, année académique, QR, signature du signataire. Le lien est gardé sur le résultat
(`deliberation_results.diploma_document_id`, migration `20261231110000_deliberation_diploma`) et révoqué à la
réouverture de la délibération, comme le relevé et l'attestation. L'émission du diplôme ne passe pas l'étudiant
« diplômé » : la scolarité le confirme dans Anciens → À diplômer (module 23c). Le modèle reste à aligner sur le
diplôme réel d'IUP-Santé quand l'école l'aura fourni.

**Étape 5 — export Excel de la promotion** (bouton « Classeur de la promotion » d'une délibération annuelle validée ;
`GET /deliberations/:id/promotion-export`, permission `deliberations.deliberation.manage`). Le classeur reprend les
semestres de la promotion jusqu'à l'année de la délibération : pour chaque niveau de la formation, les classes de
l'année académique correspondante (une année de moins par niveau en dessous) et leurs délibérations de période
validées, résultat de rattrapage retenu s'il existe. Une ligne par étudiant, par ordre alphabétique : identité, notes
des EC (en-tête = code de l'EC, note absente = texte réglé), puis par UE les composantes (EF, part EF, ES, part ES),
1re session, rattrapage retenu, note, crédits et décision, et en fin de ligne les résultats du semestre et, au
dernier semestre de l'année, ceux de l'année. Au dernier niveau s'ajoutent les onglets des attestations et des
diplômes (admis classés par moyenne de cursus, numéros émis). Nombres en texte à deux décimales avec virgule
(« 12,00 »), moyenne de cursus en nombre, comme le fichier de l'école ; rien n'est recalculé.

Le **format** (noms d'onglets, en-têtes avec `{ue}`, `{semester}`, `{year}`, titres de fichier et lignes d'identité
avec variables, ordre des colonnes) est réglé par l'établissement dans Délibérations → Réglages
(`GET`/`PUT /deliberation-settings/promotion-export`, colonne `deliberation_settings.promotion_export`, migration
`20261231120000_promotion_export_format`). Sans réglage, le format proposé reprend la disposition du classeur
d'IUP-Santé, libellés des décisions compris (« Admis(e) d'office », « Passage conditionnel »…, réglables). Sur le
classeur réel (S1 : 13 004 cellules sur 13 311 identiques), les différences restantes sont : l'ordre des lignes (tri
par matricule, l'ordre de la liste de l'école n'est pas connu), le « 10.00 » de la colonne de rattrapage (EDUCORE
montre la note retenue), quelques moyennes à 0,01 près (l'école arrondit les étapes intermédiaires) et les coquilles
du fichier (« 0 », « I93 », la note de 23/20). Au dernier niveau du cursus, une année admise avec dettes est proposée
en rattrapage ou en redoublement, jamais en passage conditionnel. L'émission des attestations et diplômes se fait par
lots de 25 (un PDF par lot) pour rester sous le délai de la passerelle.

## 1. Besoin

- Chaque école a son propre fichier Excel : l'import est **générique** (correspondance des colonnes enregistrée par
  établissement, réutilisable), jamais codé pour un fichier précis.
- Une promotion à la fois (ex. `P2223LSIO-I_Relevés de notes.xlsx` : Licence SIO option Infirmier, 2022-2025, onglets
  S1 à S6, Attestation_réussite, Diplome).
- Les notes S1 à S6 sont importées ; **EDUCORE recalcule** les résultats avec la règle de l'établissement, puis produit
  relevés, attestations et diplômes par le circuit habituel (délibérations, documents vérifiables).
- L'export Excel d'une promotion reproduit exactement le fichier de l'école, y compris « Titre fichier » et « Première
  ligne ».

## 2. Ce que contient le fichier d'IUP-Santé

Une ligne par étudiant et par onglet de semestre : N°, Titre fichier, Matricule, Prénom, Nom, Première ligne, puis
pour chaque UE : les notes des EC (codes `SIO1111`…), `EF20`, `EF40`, `ES20`, `ES60`, `PS20`, `DS20`, `UE…M` (note),
`UE…C` (crédits acquis), `UE…D` (décision), et en fin de ligne `MSn`, `Men`, `Crn`, `Den` (+ `MLn`, `MeLn`, `CrLn`,
`DeLn` sur les semestres pairs). Valeurs seules, aucune formule ; nombres en texte (« 12,00 ») ; « - » = absent.

Pièges relevés :

- la colonne de rattrapage (`DS20`) affiche souvent le plafond « 10.00 » au lieu de la note : la note retenue est
  celle de l'UE (`UE…M`) ;
- une coquille d'en-tête (`ES2023` au lieu de `ES20123` en S2), une note de 23/20, une cellule « 10.00,75 », une ligne
  S6 à 0.

## 3. Règle de calcul (vérifiée)

Rejouée par le moteur `computeResults` sur toute la promotion : 5 491 notes d'UE sur 5 496 identiques, 823 moyennes
de semestre sur 827, toutes les décisions de semestre et les 413 décisions annuelles identiques ; les écarts sont les
cellules erronées ci-dessus. Paramètres (aucun n'est codé en dur, tout est dans la règle et la maquette) :

| Élément                                                                          | Paramètre                                                                 |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| EF = moyenne des EC pondérée (poids fractionnaires = crédits des EC)             | composante `ef` (40, niveau matière), coefficient de la ligne de maquette |
| ES noté une fois par UE                                                          | composante `es` (60, niveau UE)                                           |
| Pas d'arrondi intermédiaire                                                      | `scale.rounding: 'none'`                                                  |
| Rattrapage d'UE remplacé, plafonné à 10                                          | `retake: { policy: 'replace_capped', cap: 10, level: 'unit' }`            |
| UE validée à 10, sans compensation entre UE                                      | `period.compensation: false`                                              |
| Moyenne du semestre pondérée par un coefficient d'UE ≠ crédits                   | `period.average: 'coefficient'`, coefficient de l'UE                      |
| Moyenne annuelle = moyenne simple des 2 semestres                                | `year.periodWeight: 'equal'`                                              |
| 60 crédits : admis d'office ; ≥ 70 % : passage conditionnel ; sinon redoublement | `year.conditionalCreditsPercent: 70` (pas de passage conditionnel en L3)  |
| Moyenne de cursus = moyenne des 6 semestres                                      | attestation et diplôme                                                    |

Coefficients déduits des notes (à confirmer avec les formules officielles) : S1 UE 2, 4, 4, 1, 4, 1 ; EC de l'UE 112
3, 1, 1, 1, 1, 1 ; etc. (fichier de travail `maquette.json`).

## 4. Déroulé prévu

1. **Fichier** : dépôt du classeur ; EDUCORE liste les onglets et les en-têtes.
2. **Correspondance** (enregistrée comme modèle d'import de l'établissement) :
   - onglet → année de la formation et semestre ;
   - colonnes d'identité (matricule, nom, prénom, ligne d'identité) ;
   - colonnes de notes repérées par motifs avec `{ue}` (ex. `ES20{ue}`, `DS20{ue}`, contrôle `UE{ue}M`) et colonnes
     d'EC repérées par le code des lignes de maquette ;
   - option « note de rattrapage lue dans la note de l'UE » ;
   - colonnes de contrôle (moyenne, crédits, décision) comparées au recalcul.
3. **Maquette** : si elle n'existe pas, proposée à partir des en-têtes (codes UE/EC, crédits) avec les coefficients
   déduits des notes ; les intitulés sont complétés à la main ou depuis un relevé.
4. **Aperçu** : étudiants (existants retrouvés par matricule, ou à créer), notes illisibles ou hors barème, écarts
   entre le recalcul d'EDUCORE et les colonnes de contrôle ; exclusion d'étudiants (redoublants) avant validation.
5. **Validation** : en une transaction par année, inscriptions, évaluations validées et verrouillées, notes ;
   délibérations des semestres (sessions normale et rattrapage) et de l'année calculées puis validées ; audit.
6. **Attestations et diplômes** : numéros repris du fichier (`AA2425LSIO-I_A001`, `…_D001`) ou attribués par la
   numérotation de l'établissement.
7. **Export** : classeur au format de l'école (mêmes onglets, colonnes, « Titre fichier », « Première ligne »).

## 5. Décisions

- 14/12/2026 : **tous les étudiants du fichier sont importés**, redoublants compris (ils comptent dans les statistiques
  de la promotion ; chaque étudiant garde ses vrais résultats, les fichiers des promotions suivantes s'ajoutent à la
  même fiche par le matricule). Les documents se génèrent sur une **sélection d'étudiants** : relevés pour tous ou
  pour les étudiants cochés ; attestations et diplômes proposés seulement à ceux qui ont validé le cursus.

## 6. Questions ouvertes

- Intitulés des EC et UE de S2 à S6 (un relevé PDF par semestre suffit).
- Formules officielles, pour confirmer les coefficients déduits.
- Modèle du diplôme d'IUP-Santé (en-tête officiel, signataires, texte) pour reproduire le document à l'identique.

## Navigation des archives et tableau de bord

- **Délibérations** et la nouvelle entrée de menu **Relevés et diplômes** (Scolarité) rangent les délibérations par
  année (onglets) → niveau (Licence 1, Master 1…) → filière (classe) → semestres et année. L'état est dans l'URL
  (`?annee=&niveau=&classe=`), le retour arrière du navigateur remonte d'un cran.
- Deux entrées distinctes. **Délibérations** : le travail du jury (cartes des semestres et de l'année, statut en
  simple information, « Ouvrir » explicite) et, une fois une délibération validée, un lien vers les documents de la
  filière. **Relevés et diplômes** : tous les documents d'une filière en trois onglets (`?onglet=`) — **Relevés de
  notes** (un bouton par semestre validé et par étudiant), **Attestations de réussite** et **Diplômes** (liste de la
  délibération annuelle validée, émission par lots de 25).
- Un document déjà émis est rouvert avec son numéro (duplicata d'un document perdu) ; sinon il est émis. Aucun
  message n'est envoyé à l'étudiant : seule la publication notifie, et les promotions importées ne sont pas publiées.
- Tableau de bord : l'indicateur **Étudiants formés** (`results.trained`) compte, toutes années confondues, les
  étudiants admis à la délibération annuelle validée du dernier niveau de leur formation ; le détail par campus
  s'affiche quand l'établissement en a plusieurs (et `results.trained_by_campus` en graphique).

import type { DocumentTemplateVariable } from '@educore/validation';
import type { DocumentTemplate } from '../documents/document-generator';

/**
 * Modèles de documents du module 13 (D-53). Les relevés et l'attestation sont des modèles « page entière » :
 * l'établissement reproduit son propre document (en-tête, bandeau, cadre, colonnes) en modifiant le texte du
 * modèle ; les données viennent toujours des résultats validés de la délibération (notes réellement enregistrées).
 * Trois relevés sont proposés au départ, chacun sur un modèle existant :
 *  - `transcript_components` : relevé détaillé par UE (note formative par matière, examen d'UE, 1re et 2e session) ;
 *  - `transcript_ranks` : relevé par UE avec moyenne, coefficient et rang par matière, moyenne et rang de classe ;
 *  - `transcript_summary` : bulletin par bloc, résultats de la classe, absences et récapitulatif annuel.
 */

export interface BulletinSubject {
  code: string;
  name: string;
  coefficient: string;
  credits: number;
  average: string;
  /** Note de la première composante de matière (EF…). */
  mark: string;
  rank: string;
  classAverage: string;
}

export interface BulletinUnit {
  index: number;
  code: string;
  name: string;
  credits: number;
  creditsEarned: number;
  average: string;
  status: string;
  statusLabel: string;
  firstSession: string;
  retake: string;
  /** Moyenne des matières sur la composante de matière (Moy EF), et sa part (EF 40 %). */
  subjectMark: string;
  subjectWeighted: string;
  /** Composante d'UE (ES) et sa part (ES 60 %). */
  unitMark: string;
  unitWeighted: string;
  rank: string;
  classAverage: string;
  subjectCount: number;
  subjects: BulletinSubject[];
}

export interface BulletinPeriod {
  label: string;
  average: string;
  credits: number;
  creditsEarned: number;
  statusLabel: string;
  units: BulletinUnit[];
}

export interface BulletinData {
  title: string;
  student: {
    lastName: string;
    firstName: string;
    fullName: string;
    matricule: string;
    sex: string;
    birthDate: string;
    birthDateLong: string;
    birthPlace: string;
    nationality: string;
    civility: string;
    born: string;
    /** « inscrite » / « inscrit » ; « l’intéressée » / « l’intéressé » ; « admise » / « admis ». */
    enrolled: string;
    concerned: string;
    admitted: string;
    /** « déclarée » / « déclaré ». */
    declared: string;
    /** « L’intéressée » (début de phrase). */
    Concerned: string;
    /** « La titulaire », « Le titulaire » (signature du diplôme). */
    Holder: string;
  };
  enrollment: {
    academicYear: string;
    degree: string;
    program: string;
    level: string;
    levelOrdinal: string;
    /** Rang du niveau et son suffixe (« 1 » + « ère »), pour l'écrire en exposant comme le modèle. */
    levelNumber: string;
    levelSuffix: string;
    className: string;
    classCode: string;
    specialization: string;
    campus: string;
    /** Habilitation et accréditation de la formation (paragraphe de l'attestation). */
    accreditation: string;
    /** « LMD » quand le diplôme relève du système LMD, sinon vide. */
    lmd: string;
  };
  period: { label: string; index: number; session: string; isYear: boolean };
  columns: {
    subjectLabel: string;
    subjectShort: string;
    subjectShare: string;
    unitLabel: string;
    unitShort: string;
    unitShare: string;
    hasUnitComponent: boolean;
  };
  units: BulletinUnit[];
  periods: BulletinPeriod[];
  result: {
    average: string;
    finalAverage: string;
    credits: number;
    creditsEarned: number;
    decision: string;
    decisionLabel: string;
    mention: string;
    rank: string;
    juryPoints: string;
    appreciation: string;
    observation: string;
    absences: string;
    statusLabel: string;
    juryDate: string;
  };
  class: { headcount: number; average: string; min: string; max: string };
  year: {
    periods: { label: string; average: string; credits: number; creditsEarned: number }[];
    average: string;
    credits: number;
    creditsEarned: number;
  };
  appreciations: { label: string; checked: boolean }[];
  /** Mise en page : réduction uniforme (1 = taille normale) pour que le relevé tienne sur une page. */
  layout: { zoom: string };
}

/**
 * Hauteur estimée (mm) de chaque modèle : en-tête, ligne de matière, bloc d'UE, bas de page. Au-delà de la hauteur
 * utile d'une page A4, la page est réduite d'autant (zoom) : le relevé reste sur une seule page.
 */
const FIT: Record<string, { head: number; subject: number; unit: number; tail: number }> = {
  'deliberations.transcript_components': { head: 45, subject: 5.9, unit: 9.5, tail: 34 },
  'deliberations.transcript_ranks': { head: 66, subject: 6.2, unit: 25, tail: 115 },
  'deliberations.transcript_summary': { head: 75, subject: 4.8, unit: 14, tail: 120 },
};
const USABLE_HEIGHT = 297 - 30;

export function fitZoom(template: string, units: { subjects: unknown[] }[]): string {
  const f = FIT[template] ?? FIT['deliberations.transcript_components']!;
  const subjects = units.reduce((t, u) => t + u.subjects.length, 0);
  const height = f.head + f.tail + units.length * f.unit + subjects * f.subject;
  return height <= USABLE_HEIGHT
    ? '1'
    : (Math.floor((USABLE_HEIGHT / height) * 100) / 100).toFixed(2);
}

const SUBJECT: BulletinSubject = {
  code: 'SIO1111',
  name: 'Déontologie et éthique professionnelle',
  coefficient: '1',
  credits: 1,
  average: '14,00',
  mark: '14,00',
  rank: '2',
  classAverage: '12,40',
};

const UNIT: BulletinUnit = {
  index: 1,
  code: 'SIO111',
  name: 'Connaissances de base liées aux fonctions infirmières et sages-femmes',
  credits: 4,
  creditsEarned: 4,
  average: '13,15',
  status: 'validated',
  statusLabel: 'Validée',
  firstSession: '13,15',
  retake: '',
  subjectMark: '13,38',
  subjectWeighted: '5,35',
  unitMark: '13,00',
  unitWeighted: '7,80',
  rank: '3',
  classAverage: '12,10',
  subjectCount: 2,
  subjects: [SUBJECT, { ...SUBJECT, code: 'SIO1112', name: 'Système national de santé' }],
};

export const BULLETIN_SAMPLE: BulletinData = {
  title: 'Relevé de notes',
  student: {
    lastName: 'DIALLO',
    firstName: 'Khadidiatou',
    fullName: 'DIALLO Khadidiatou',
    matricule: '2223LSIO-I037',
    sex: 'F',
    birthDate: '04/12/2003',
    birthDateLong: '4 décembre 2003',
    birthPlace: 'Nioro du Rip (Sénégal)',
    nationality: 'Sénégalaise',
    civility: 'Madame',
    born: 'née',
    enrolled: 'inscrite',
    concerned: 'l’intéressée',
    admitted: 'admise',
    declared: 'déclarée',
    Concerned: 'L’intéressée',
    Holder: 'La titulaire',
  },
  enrollment: {
    academicYear: '2026-2027',
    degree: 'Licence',
    program: 'Licence en sciences infirmières et obstétricales',
    level: 'Licence 1',
    levelOrdinal: '1re année',
    levelNumber: '1',
    levelSuffix: 'ère',
    className: 'LSIO 1 — Infirmier',
    classCode: 'LSIO1-I',
    specialization: 'Infirmier',
    campus: 'Dakar',
    accreditation:
      'Cette formation est dispensée dans le cadre de l’habilitation de l’établissement à délivrer des diplômes du système Licence-Master-Doctorat (LMD), accordée par l’arrêté n°001154 du 18 janvier 2023, ainsi que du programme accrédité par l’Autorité Nationale d’Assurance Qualité de l’enseignement Supérieur (ANAQ-Sup), sous la référence ANAQ-Sup/AC N°000061/2026.',
    lmd: 'LMD',
  },
  period: { label: 'Semestre 1', index: 1, session: 'Session normale', isYear: false },
  columns: {
    subjectLabel: 'Évaluation formative',
    subjectShort: 'EF',
    subjectShare: '40 %',
    unitLabel: 'Évaluation sommative',
    unitShort: 'ES',
    unitShare: '60 %',
    hasUnitComponent: true,
  },
  units: [UNIT],
  periods: [
    {
      label: 'Semestre 1',
      average: '13,15',
      credits: 30,
      creditsEarned: 30,
      statusLabel: 'Validé',
      units: [UNIT],
    },
  ],
  result: {
    average: '13,15',
    finalAverage: '13,15',
    credits: 30,
    creditsEarned: 30,
    decision: 'admitted',
    decisionLabel: 'Admise',
    mention: 'Assez bien',
    rank: '2',
    juryPoints: '',
    appreciation: 'Encouragements',
    observation: '',
    absences: '0',
    statusLabel: 'Validé',
    juryDate: '18 septembre 2027',
  },
  class: { headcount: 39, average: '12,47', min: '5,13', max: '17,79' },
  year: {
    periods: [
      { label: 'Semestre 1', average: '13,15', credits: 30, creditsEarned: 30 },
      { label: 'Semestre 2', average: '13,48', credits: 30, creditsEarned: 30 },
    ],
    average: '13,31',
    credits: 60,
    creditsEarned: 60,
  },
  appreciations: [
    { label: 'Félicitations', checked: false },
    { label: 'Encouragements', checked: true },
    { label: 'Tableau d’honneur', checked: false },
    { label: 'Avertissement', checked: false },
    { label: 'Blâme', checked: false },
  ],
  layout: { zoom: '1' },
};

/** Variables déclarées d'après l'exemple : « student.fullName », « units[].subjects[].name »… */
export function variablesOf(sample: unknown, prefix = ''): DocumentTemplateVariable[] {
  if (!sample || typeof sample !== 'object') return [];
  const out: DocumentTemplateVariable[] = [];
  for (const [key, value] of Object.entries(sample as Record<string, unknown>)) {
    const name = prefix + key;
    out.push({ name, label: LABELS[name] ?? name });
    if (Array.isArray(value)) out.push(...variablesOf(value[0], `${name}[].`));
    else if (value && typeof value === 'object') out.push(...variablesOf(value, `${name}.`));
  }
  return out;
}

const LABELS: Record<string, string> = {
  title: 'Titre du document',
  'student.fullName': 'Nom complet',
  'student.matricule': 'Matricule',
  'student.birthDate': 'Date de naissance (jj/mm/aaaa)',
  'student.birthPlace': 'Lieu de naissance',
  'student.civility': 'Civilité',
  'student.born': '« né » ou « née »',
  'enrollment.academicYear': 'Année académique',
  'enrollment.program': 'Formation',
  'enrollment.levelOrdinal': 'Année d’études (1re année…)',
  'enrollment.specialization': 'Spécialité / option',
  'enrollment.accreditation': 'Habilitation et accréditation de la formation',
  'period.label': 'Période (Semestre 1…)',
  units: 'Liste des UE (bloc {{#each units}})',
  'units[].subjects': 'Matières de l’UE (bloc {{#each subjects}})',
  'result.average': 'Moyenne de la période',
  'result.mention': 'Mention',
  'result.decisionLabel': 'Décision du jury',
  'result.rank': 'Rang',
  'class.headcount': 'Effectif de la classe',
  'class.average': 'Moyenne de la classe',
  appreciations: 'Appréciations (bloc {{#each appreciations}})',
};

export const BULLETIN_VARIABLES = variablesOf(BULLETIN_SAMPLE);

// ─── Relevé détaillé par UE (modèle IUP-Santé) ─────────────────────────────────

const COMPONENTS_BODY = `<style>
  .rv { --c: #5b21b6; --a: {{institution.accentColor}}; --g: #3f9b3a; }
  .rv .head { display: grid; grid-template-columns: 50mm 1fr 46mm; align-items: center; }
  .rv .head img { max-height: 17mm; max-width: 44mm; object-fit: contain; }
  .rv .ttl { text-align: center; color: var(--c); }
  .rv .ttl h1 { margin: 0; font-size: 24pt; letter-spacing: .02em; line-height: 1.1; }
  .rv .ttl .y { display: inline-block; font-size: 13pt; font-weight: 700; color: var(--c); border-bottom: .6mm solid var(--a); padding: 0 1mm .6mm; }
  .rv .ttl .y .l { color: var(--g); }
  .rv .side { text-align: right; color: var(--c); font-weight: 700; font-size: 10.5pt; line-height: 1.5; }
  .rv .side .p { text-transform: uppercase; }
  .rv .side span { color: #1f2937; font-weight: 400; margin-left: 2mm; }
  .rv .who { text-align: center; font-weight: 700; font-size: 12pt; margin: 3mm 0 .5mm; }
  .rv .ins { text-align: center; margin-bottom: 2mm; font-size: 10.5pt; } .rv .ins b { color: var(--c); }
  .rv .ins b { display: inline-block; } .rv .ins b::first-letter { text-transform: uppercase; } .rv .up { text-transform: uppercase; }
  .rv table { width: 100%; border-collapse: separate; border-spacing: .6mm; font-size: 9pt; line-height: 1.15; }
  .rv th { color: #111827; font-weight: 700; border: .25mm solid #c7cbd6; padding: 1mm; text-align: center; font-size: 8.5pt; }
  .rv td { border: .25mm solid #c7cbd6; padding: .5mm 1.5mm; text-align: center; }
  .rv td.ec { text-align: left; }
  .rv .ue td { border: 0; text-align: left; padding: .3mm 0 1mm; }
  .rv .ue .n { color: #1E0B3D; font-weight: 700; font-size: 9.5pt; }
  .rv .ue .m { color: #374151; }
  .rv .box { position: relative; border: .4mm solid var(--c); border-radius: 2.5mm; padding: 3mm 7mm 2mm; margin-top: 4mm; }
  .rv .rt { position: absolute; top: -2.6mm; left: 6mm; background: #fff; padding: 0 1.5mm; color: var(--c); font-weight: 700; text-decoration: underline; font-size: 10.5pt; line-height: 1.1; }
  .rv .res { display: flex; justify-content: space-between; font-size: 10.5pt; }
  .rv .res .k { font-weight: 700; color: #1E0B3D; text-decoration: underline; }
  .rv .res .v { color: var(--c); }
  .rv .res .u { font-weight: 700; color: #1E0B3D; }
  .rv .foot { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 1.5mm; }
  .rv .sig { text-align: center; width: 85mm; position: relative; font-size: 9pt; line-height: 1.35; }
  .rv .sig .t { font-weight: 700; font-size: 10.5pt; color: #1E0B3D; border-bottom: .5mm solid var(--a); margin-bottom: .8mm; }
  .rv .sig .img { position: absolute; left: 0; right: 0; top: 3mm; height: 22mm; }
  .rv .sig .img img { position: absolute; left: 50%; top: 0; max-height: 22mm; max-width: 55mm; transform: translateX(-50%); }
  .rv .qr { display: flex; gap: 2mm; align-items: center; font-size: 7pt; color: #64748b; margin-bottom: 1.5mm; }
  .rv .qr img { width: 14mm; height: 14mm; }
</style>
<div class="page rv"><div class="fit" style="zoom:{{layout.zoom}}">
  <div class="head">
    <div>{{#if images.logo}}<img src="{{images.logo}}" alt="">{{/if}}</div>
    <div class="ttl"><h1>RELEVÉ DE NOTES</h1><div class="y"><span class="l">Année Académique:</span> {{enrollment.academicYear}}</div></div>
    <div class="side"><div class="p">{{period.label}}</div>NIE:<span>{{student.matricule}}</span></div>
  </div>
  <div class="who">{{student.firstName}} {{student.lastName}}, {{student.born}} le {{student.birthDate}}{{#if student.birthPlace}} à <span class="up">{{student.birthPlace}}</span>{{/if}}</div>
  <div class="ins"><b>{{student.enrolled}} en</b> : {{enrollment.levelNumber}}<sup>{{enrollment.levelSuffix}}</sup> année de {{enrollment.program}}{{#if enrollment.specialization}}, Option {{enrollment.specialization}}{{/if}} ({{enrollment.classCode}})</div>
  <table>
    <thead><tr>
      <th style="width:44%">Élément constitutif</th>
      <th>{{columns.subjectShort}}<br>/20</th>
      <th>Moy {{columns.subjectShort}}<br>/20</th>
      <th>{{columns.subjectShort}}<br>{{columns.subjectShare}}</th>
      {{#if columns.hasUnitComponent}}<th>{{columns.unitShort}}<br>/20</th><th>{{columns.unitShort}}<br>{{columns.unitShare}}</th>{{/if}}
      <th>1ère<br>Session /20</th>
      <th>2ème<br>Session /20</th>
    </tr></thead>
    <tbody>
    {{#each units}}
      {{#each subjects}}<tr>
        <td class="ec">{{name}} ({{code}})</td>
        <td>{{mark}}</td>
        {{#if first}}<td rowspan="{{subjectCount}}">{{subjectMark}}</td>
        <td rowspan="{{subjectCount}}">{{subjectWeighted}}</td>
        {{#if columns.hasUnitComponent}}<td rowspan="{{subjectCount}}">{{unitMark}}</td><td rowspan="{{subjectCount}}">{{unitWeighted}}</td>{{/if}}
        <td rowspan="{{subjectCount}}"><b>{{firstSession}}</b></td>
        <td rowspan="{{subjectCount}}"><b>{{retake}}</b></td>{{/if}}
      </tr>{{/each}}
      <tr class="ue"><td colspan="8"><span class="n">UE {{index}} : {{name}} ({{code}})</span><br>
        <span class="m">Moyenne : <b>{{average}}</b> /20 &nbsp;&nbsp;&nbsp; Crédits : <b>{{creditsEarned}}</b> /{{credits}} &nbsp;&nbsp;&nbsp; Décision : <b>{{statusLabel}}</b></span></td></tr>
    {{/each}}
    </tbody>
  </table>
  <div class="box">
    <div class="rt">Résultat {{#if period.isYear}}de l’année{{else}}<span style="text-transform:lowercase">{{period.label}}</span>{{/if}}:</div>
    <div class="res">
      <div><span class="k">Moyenne :</span> <span class="v">{{result.finalAverage}}</span> <span class="u">/20</span></div>
      <div><span class="k">Mention :</span> <span class="v">{{result.mention}}</span></div>
      <div><span class="k">Crédits :</span> <span class="v">{{result.creditsEarned}}</span><span class="u">/{{result.credits}}</span></div>
      <div><span class="k">Décision du jury :</span> <span class="v">{{result.decisionLabel}}</span></div>
    </div>
  </div>
  <div class="foot">
    <div class="dt"><div class="qr">{{#if images.qr}}<img src="{{images.qr}}" alt="">{{/if}}<div>N° {{document.number}}<br>Vérification : {{document.verificationUrl}}</div></div>
      {{#if institution.city}}Fait à {{institution.city}}, le{{else}}Le{{/if}} {{document.date}}.
    </div>
    <div class="sig">{{#if signatory}}<div class="t">{{signatory.title}}</div><div>{{signatory.fullName}}</div>{{#if signatory.qualification}}<div>{{signatory.qualification}}</div>{{/if}}{{#if images.signature}}<div class="img">{{#if images.stamp}}<img src="{{images.stamp}}" alt="">{{/if}}<img src="{{images.signature}}" alt=""></div>{{/if}}{{/if}}</div>
  </div>
</div></div>`;

// ─── Relevé par UE avec rangs (modèle EC2LT) ───────────────────────────────────

const RANKS_BODY = `<style>
  .rk { font-family: 'Times New Roman', serif; font-size: 10pt; }
  .rk .head { display: flex; justify-content: space-between; }
  .rk .head img { max-height: 24mm; max-width: 60mm; object-fit: contain; }
  .rk .acc { font-size: 7.5pt; color: #b91c1c; font-weight: 700; }
  .rk .dept { text-align: center; font-weight: 700; font-size: 13pt; letter-spacing: .04em; margin-top: 3mm; }
  .rk .lvl { text-align: center; } .rk .lvl u { font-weight: 700; }
  .rk h1 { text-align: center; font-size: 13pt; margin: 2mm 0; }
  .rk .id { margin: 0 0 2mm 10mm; font-weight: 700; } .rk .id td { padding: .3mm 2mm; border: 0; }
  .rk table.u { width: 92%; margin: 0 auto; border-collapse: collapse; }
  .rk table.u td, .rk table.u th { border: .3mm solid #111; padding: .6mm 1.5mm; }
  .rk .uh td { font-weight: 700; text-decoration: underline; }
  .rk .c { text-align: center; width: 15mm; }
  .rk .r { text-align: center; font-weight: 700; }
  .rk .bot { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin: 4mm 4%; }
  .rk .bot table { width: 100%; border-collapse: collapse; } .rk .bot td { border: .3mm solid #111; padding: .8mm 2mm; }
  .rk .foot { text-align: center; font-size: 8.5pt; font-weight: 700; margin-top: 6mm; border-top: .3mm solid #94a3b8; padding-top: 2mm; }
  .rk .sig { text-align: center; } .rk .sig img { max-height: 30mm; }
</style>
<div class="page rk"><div class="fit" style="zoom:{{layout.zoom}}">
  <div class="head">
    <div>{{#if images.logo}}<img src="{{images.logo}}" alt="">{{/if}}<div class="acc">{{institution.approvalRef}}</div></div>
    <div>Année académique : {{enrollment.academicYear}}</div>
  </div>
  <div class="dept">{{enrollment.degree}} — {{enrollment.program}}</div>
  <div class="lvl"><u>{{enrollment.levelOrdinal}}</u><br>{{enrollment.specialization}}</div>
  <h1>RELEVÉ DE NOTES du {{period.label}}</h1>
  <table class="id">
    <tr><td>PRÉNOM(S) &amp; NOM</td><td>: {{student.firstName}} {{student.lastName}}</td></tr>
    <tr><td>DATE ET LIEU DE NAISSANCE</td><td>: {{student.birthDate}}{{#if student.birthPlace}} à {{student.birthPlace}}{{/if}}</td></tr>
    <tr><td>Matricule</td><td>: {{student.matricule}}</td></tr>
  </table>
  <table class="u">
  {{#each units}}
    <tr class="uh"><td colspan="4">UE{{index}} - {{name}}</td></tr>
    <tr><td>Matières</td><td class="c"><b>MOY</b></td><td class="c"><b>COEF</b></td><td class="c"><b>RANG</b></td></tr>
    {{#each subjects}}<tr><td>{{code}} : {{name}}</td><td class="c">{{average}}</td><td class="c">{{coefficient}}</td><td class="c">{{rank}}</td></tr>{{/each}}
    <tr><td class="r">Moyenne UE{{index}}</td><td></td><td class="c"><b>{{average}}</b></td><td></td></tr>
    <tr><td class="r">Crédit UE{{index}}</td><td></td><td class="c"><b>{{creditsEarned}}</b></td><td></td></tr>
    <tr><td><b>Résultats UE{{index}}</b></td><td colspan="3" class="r">{{statusLabel}}</td></tr>
  {{/each}}
  </table>
  <div class="bot">
    <table>
      <tr><td>Crédits obtenus : {{result.creditsEarned}} /{{result.credits}}</td><td>Moyenne élève : {{result.finalAverage}} /20</td></tr>
      <tr><td>Semestre : {{result.statusLabel}}</td><td>Moyenne classe : {{class.average}} /20<br>Rang général : {{result.rank}}</td></tr>
      <tr><td>Effectif : {{class.headcount}}</td><td></td></tr>
    </table>
    <table><tr><td style="text-align:center"><b>Observations</b></td></tr><tr><td style="height:18mm">{{result.observation}}</td></tr></table>
    <table><tr><td colspan="2" style="text-align:center">APPRÉCIATIONS</td></tr>
      {{#each appreciations}}<tr><td>{{label}}</td><td style="width:15mm;text-align:center">{{#if checked}}✕{{/if}}</td></tr>{{/each}}
    </table>
    <div class="sig">{{#if signatory}}<b>{{signatory.title}}</b><br>{{#if images.signature}}<img src="{{images.signature}}" alt="">{{/if}}<br>{{signatory.fullName}}{{/if}}</div>
  </div>
  <div class="foot">{{institution.address}}{{#if institution.city}}, {{institution.city}}{{/if}}<br>{{institution.phone}} {{#if institution.website}}· {{institution.website}}{{/if}} {{#if institution.email}}· {{institution.email}}{{/if}}<br><span style="font-weight:400">N° {{document.number}} · Vérification : {{document.verificationUrl}}</span></div>
</div></div>`;

// ─── Bulletin par bloc avec résultats de la classe (modèle ESMT) ───────────────

const SUMMARY_BODY = `<style>
  .bs { font-family: Arial, sans-serif; font-size: 8.5pt; }
  .bs .logo { text-align: center; } .bs .logo img { max-height: 20mm; }
  .bs .addr { text-align: center; font-size: 7.5pt; margin-top: 2mm; }
  .bs h1 { text-align: center; font-size: 10pt; margin: 1mm 0 0; font-weight: 400; }
  .bs h2 { text-align: center; font-size: 10pt; color: #15803d; margin: 0 0 2mm; }
  .bs table { width: 100%; border-collapse: collapse; margin-bottom: 1.5mm; }
  .bs td { padding: .6mm 1.5mm; }
  .bs .box { border: .4mm solid #111; }
  .bs .grid td { border: .2mm solid #64748b; }
  .bs .band { text-align: center; color: #1d4ed8; border: .3mm solid #111; }
  .bs .k { width: 22mm; } .bs .v { font-weight: 700; }
  .bs .num { text-align: right; width: 22mm; }
  .bs .center { text-align: center; }
  .bs .appr { width: 75mm; border: .4mm solid #111; margin-top: 6mm; }
  .bs .appr .t { border-bottom: .3mm solid #111; text-align: center; padding: .8mm; }
  .bs .appr .b { padding: 2mm; font-size: 11pt; min-height: 24mm; }
  .bs .sig { margin-top: 8mm; font-weight: 700; font-size: 9pt; } .bs .sig img { max-height: 30mm; display: block; }
  .bs .qr { position: absolute; right: 14mm; bottom: 12mm; display: flex; gap: 2mm; align-items: center; font-size: 7pt; color: #64748b; }
  .bs .qr img { width: 16mm; height: 16mm; }
</style>
<div class="page bs"><div class="fit" style="zoom:{{layout.zoom}}">
  <div class="logo">{{#if images.logo}}<img src="{{images.logo}}" alt="">{{/if}}</div>
  <div class="addr">{{institution.address}} {{institution.city}} {{#if institution.phone}}Tél {{institution.phone}}{{/if}}</div>
  <h1>BULLETIN DE NOTES</h1>
  <h2>{{enrollment.program}}</h2>
  <table class="box"><tr><td class="k">Classe :</td><td class="v">{{enrollment.classCode}}</td><td>Année académique :</td><td class="v">{{enrollment.academicYear}}</td><td>Effectif :</td><td class="v">{{class.headcount}}</td></tr>
    <tr><td class="k">Spécialité :</td><td class="v" colspan="5">{{enrollment.specialization}}</td></tr></table>
  <table class="box">
    <tr><td class="k">Matricule :</td><td class="v">{{student.matricule}}</td><td></td><td></td></tr>
    <tr><td class="k">Sexe :</td><td class="v">{{student.sex}}</td><td></td><td></td></tr>
    <tr><td class="k">Nom :</td><td class="v">{{student.lastName}}</td><td>Prénom(s) :</td><td class="v">{{student.firstName}}</td></tr>
    <tr><td class="k">Né(e) le</td><td>{{student.birthDate}} &nbsp; à {{student.birthPlace}}</td><td>Nationalité :</td><td class="v">{{student.nationality}}</td></tr>
  </table>
  <table class="band"><tr><td>{{period.label}}</td></tr></table>
  {{#each units}}
  <table class="grid">
    <tr><td colspan="3">{{name}}</td></tr>
    <tr><td class="center">MODULE</td><td class="num center">Coef.</td><td class="num center">Note/20</td></tr>
    {{#each subjects}}<tr><td>{{name}}</td><td class="num">{{coefficient}}</td><td class="num">{{average}}</td></tr>{{/each}}
    <tr><td class="center">Moyenne du bloc</td><td colspan="2" class="center">{{average}}</td></tr>
  </table>
  {{/each}}
  <table class="grid">
    <tr><td colspan="2" class="center">Résultats</td><td colspan="2"></td></tr>
    <tr><td>Moyenne Session :</td><td>{{result.finalAverage}} /20</td><td>Rang : {{result.rank}}</td><td>Absences : {{result.absences}}</td></tr>
    <tr><td>Moyenne Classe :</td><td>{{class.average}} /20</td><td>Max : {{class.max}}</td><td>Min : {{class.min}}</td></tr>
  </table>
  <table class="box"><tr><td style="width:40mm">Décision du jury :</td><td class="v" style="color:#1d4ed8">{{result.statusLabel}}</td></tr></table>
  {{#if year.periods}}<table class="grid" style="width:85%">
    <tr><td>Moyenne générale</td><td class="center">Moy./20</td><td>Crédits</td></tr>
    {{#each year.periods}}<tr><td>Moyenne {{label}}</td><td class="center">{{average}}</td><td>{{creditsEarned}}</td></tr>{{/each}}
    {{#if year.average}}<tr><td>Moyenne annuelle</td><td class="center">{{year.average}}</td><td>{{year.creditsEarned}}/{{year.credits}}</td></tr>{{/if}}
  </table>{{/if}}
  <div class="appr"><div class="t">Appréciation du conseil de classe</div><div class="b">{{#if result.observation}}{{result.observation}}{{else}}{{result.decisionLabel}}{{#if result.mention}}. Mention : {{result.mention}}{{/if}}{{/if}}</div></div>
  <div class="sig">{{#if signatory}}{{signatory.title}}{{#if images.signature}}<img src="{{images.signature}}" alt="">{{/if}}<span style="font-weight:400">{{signatory.fullName}}</span>{{/if}}</div>
  <div class="qr">{{#if images.qr}}<img src="{{images.qr}}" alt="">{{/if}}<div>N° {{document.number}}<br>{{document.verificationUrl}}</div></div>
</div></div>`;

// ─── Attestation de réussite ───────────────────────────────────────────────────

export interface AttestationData {
  student: BulletinData['student'];
  enrollment: BulletinData['enrollment'];
  result: {
    mention: string;
    credits: number;
    creditsEarned: number;
    juryDate: string;
    average: string;
  };
}

export const ATTESTATION_SAMPLE: AttestationData = {
  student: BULLETIN_SAMPLE.student,
  enrollment: {
    ...BULLETIN_SAMPLE.enrollment,
    level: 'Licence 3',
    levelOrdinal: '3e année',
    levelNumber: '3',
    levelSuffix: 'ème',
  },
  result: {
    mention: 'Assez bien',
    credits: 180,
    creditsEarned: 180,
    juryDate: '18 septembre 2027',
    average: '13,15',
  },
};

const ATTESTATION_BODY = `<style>
  .page.at { height: 297mm; padding: 0; overflow: hidden;
    background-color: #fff;
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><path d='M0 10h10v10h10M20 0v10h10v10M10 30h10v10M30 20v10h10M0 30h5M35 0v5' fill='none' stroke='%23e9ebf1' stroke-width='1.6'/></svg>");
    background-size: 9mm 9mm; }
  .at { --c: {{institution.color}}; --a: {{institution.accentColor}}; --f: #5b21b6; }
  .at .frame { position: absolute; inset: 0; width: 210mm; height: 297mm; }
  .at .in { position: absolute; top: 18mm; left: 21mm; right: 21mm; bottom: 16mm; display: flex; flex-direction: column; }
  .at .head { display: flex; justify-content: space-between; align-items: flex-start; }
  .at .logo img { max-height: 24mm; max-width: 62mm; object-fit: contain; }
  .at .state { width: 64mm; text-align: center; line-height: 1.25; }
  .at .state img { width: 17mm; height: 11.3mm; display: block; margin: 0 auto 1.2mm; }
  .at .state .n { font-weight: 700; font-size: 9.5pt; }
  .at .state .m { font-size: 7.5pt; margin-bottom: .8mm; }
  .at .state .t { font-size: 4.6pt; text-transform: uppercase; color: #374151; }
  .at .num { width: 64mm; margin: 2mm 0 0 auto; text-align: center; white-space: nowrap; font-weight: 700; font-size: 12.5pt; }
  .at h1 { text-align: center; font-size: 30pt; color: #14142b; margin: 1mm 0 4mm; letter-spacing: .01em; }
  .at p { font-size: 12.5pt; line-height: 1.5; text-align: justify; margin: 0 0 3.2mm; }
  .at .b { font-weight: 700; }
  .at .up { text-transform: uppercase; }
  .at .dip { line-height: 1.45; }
  .at .foot { display: flex; justify-content: space-between; align-items: flex-start; margin-top: auto; margin-bottom: 24mm; padding-top: 18mm; font-size: 12.5pt; }
  .at .sig { text-align: center; width: 94mm; font-size: 10.5pt; line-height: 1.35; position: relative; }
  .at .sig .t { font-weight: 700; font-size: 12.5pt; color: #1E0B3D; border-bottom: .5mm solid var(--a); margin-bottom: .8mm; }
  .at .sig .img { position: absolute; left: 0; right: 0; top: 4mm; height: 26mm; }
  .at .sig .img img { position: absolute; left: 50%; top: 0; max-height: 26mm; max-width: 60mm; transform: translateX(-50%); }
  .at .dt { position: relative; }
  .at .qr { position: absolute; bottom: 100%; left: 0; margin-bottom: 3mm; display: flex; gap: 2mm; align-items: center; font-size: 6pt; font-weight: 400; color: #64748b; white-space: nowrap; }
  .at .qr img { width: 13mm; height: 13mm; }
  .at .nb { position: absolute; bottom: 0; left: 0; right: 0; text-align: center; font-size: 8pt; color: #374151; }
</style>
<div class="page at">
  <svg class="frame" viewBox="0 0 210 297" preserveAspectRatio="none" aria-hidden="true">
    <path d="M27 6.5H183A20.5 20.5 0 0 0 203.5 27V270A20.5 20.5 0 0 0 183 290.5H27A20.5 20.5 0 0 0 6.5 270V27A20.5 20.5 0 0 0 27 6.5Z" fill="none" stroke="#5b21b6" stroke-width=".7"/>
    <rect x="13" y="11.5" width="184" height="274" fill="none" stroke="#5b21b6" stroke-width=".7"/>
  </svg>
  <div class="in">
    <div class="head">
      <div class="logo">{{#if images.logo}}<img src="{{images.logo}}" alt="">{{/if}}</div>
      {{#if state}}<div class="state"><img src="{{state.flag}}" alt=""><div class="n">{{state.name}}</div><div class="m">{{state.motto}}</div><div class="t">{{state.ministry}}<br>{{state.direction}}</div></div>{{/if}}
    </div>
    <div class="num">{{document.number}}</div>
    <h1>ATTESTATION DE RÉUSSITE</h1>
    <p>{{#if signatory}}{{signatory.title}}{{else}}La direction{{/if}} {{institution.ofName}}{{#if institution.acronym}} ({{institution.acronym}}){{/if}}, soussigné,</p>
    <p class="b">Atteste que :</p>
    <p class="b">{{student.civility}} {{student.firstName}} <span class="up">{{student.lastName}}</span>, {{student.born}} le {{student.birthDate}}{{#if student.birthPlace}} à <span class="up">{{student.birthPlace}}</span>{{/if}}</p>
    <p>Matricule : <span class="b">{{student.matricule}}</span></p>
    <p>a satisfait à l’ensemble des exigences académiques et pédagogiques du cursus de <span class="b">{{enrollment.program}}{{#if enrollment.specialization}}, option {{enrollment.specialization}}{{/if}}.</span></p>
    {{#if enrollment.accreditation}}<p>{{enrollment.accreditation}}</p>{{else}}{{#if institution.approvalRef}}<p>Cette formation est dispensée dans le cadre de l’habilitation de l’établissement : {{institution.approvalRef}}.</p>{{/if}}{{/if}}
    <p>À l’issue des délibérations du Jury{{#if result.juryDate}}, tenues le {{result.juryDate}}{{/if}}, et après validation de l’intégralité des <span class="b">{{result.creditsEarned}} crédits</span> requis{{#if enrollment.lmd}} conformément au système {{enrollment.lmd}}{{/if}},</p>
    <p class="dip"><span class="b">{{student.Concerned}} a été {{student.declared}} {{student.admitted}}</span> au diplôme de :<br><span class="b up">{{enrollment.program}}</span>{{#if enrollment.specialization}}<br><span class="b">Option : <span class="up">{{enrollment.specialization}}</span></span>{{/if}}{{#if result.mention}}<br>avec la mention <span class="b up">{{result.mention}}</span>{{/if}}</p>
    <p>La présente attestation certifie la réussite de <span class="b">{{student.concerned}}</span> au cursus susmentionné et lui est délivrée dans l’attente de l’établissement et de la délivrance du diplôme définitif.</p>
    <p>Elle est établie pour servir et valoir ce que de droit.</p>
    <div class="foot">
      <div class="b dt"><div class="qr">{{#if images.qr}}<img src="{{images.qr}}" alt="">{{/if}}<div>Vérification :<br>{{document.verificationUrl}}</div></div>{{#if institution.city}}Fait à {{institution.city}}, le{{else}}Le{{/if}} {{document.date}}</div>
      <div class="sig">{{#if signatory}}<div class="t">{{signatory.title}}</div>
        <div>{{signatory.fullName}}</div>{{#if signatory.qualification}}<div>{{signatory.qualification}}</div>{{/if}}
        {{#if images.signature}}<div class="img">{{#if images.stamp}}<img src="{{images.stamp}}" alt="">{{/if}}<img src="{{images.signature}}" alt=""></div>{{/if}}{{/if}}</div>
    </div>
    <div class="nb">N.B : La présente attestation est délivrée en un seul exemplaire. Toute copie destinée à être produite doit être légalisée.</div>
  </div>
</div>`;

// ─── Diplôme (A4 paysage) ──────────────────────────────────────────────────────

export interface DiplomaData {
  student: BulletinData['student'];
  enrollment: BulletinData['enrollment'];
  result: {
    /** Intitulé du diplôme en capitales (« LICENCE »). */
    degree: string;
    mention: string;
    average: string;
    juryDate: string;
    /** Année d'obtention (année de fin de l'année académique). */
    year: string;
  };
}

export const DIPLOMA_SAMPLE: DiplomaData = {
  student: ATTESTATION_SAMPLE.student,
  enrollment: ATTESTATION_SAMPLE.enrollment,
  result: {
    degree: 'LICENCE',
    mention: 'Assez bien',
    average: '13,15',
    juryDate: '18 septembre 2027',
    year: '2027',
  },
};

const DIPLOMA_BODY = `<style>
  .dp { --c: {{institution.color}}; --a: {{institution.accentColor}}; }
  .dp .frame { position: absolute; inset: 8mm; border: 1.4mm double var(--c); padding: 8mm 14mm; display: flex; flex-direction: column; }
  .dp .frame::before { content: ''; position: absolute; inset: 2.5mm; border: .3mm solid var(--a); pointer-events: none; }
  .dp .head { display: flex; justify-content: space-between; align-items: flex-start; }
  .dp .head img { max-height: 24mm; max-width: 70mm; object-fit: contain; }
  .dp .inst { text-align: center; flex: 1; font-size: 11pt; font-weight: 700; color: #1E0B3D; text-transform: uppercase; letter-spacing: .04em; padding-top: 3mm; }
  .dp .inst small { display: block; font-weight: 400; text-transform: none; letter-spacing: 0; color: #475569; font-size: 9pt; margin-top: 1mm; }
  .dp .num { width: 70mm; text-align: right; font-weight: 700; font-size: 10pt; }
  .dp .body { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .dp h1 { text-align: center; font-size: 36pt; color: var(--c); margin: 0; letter-spacing: .08em; }
  .dp h2 { text-align: center; font-size: 16pt; color: #1E0B3D; margin: 2mm 0 8mm; font-weight: 700; }
  .dp p { font-size: 13pt; line-height: 1.6; text-align: center; margin: 0 0 2.5mm; }
  .dp .name { font-size: 22pt; font-weight: 700; color: #1E0B3D; margin: 3mm 0 2mm; }
  .dp .b { font-weight: 700; }
  .dp .foot { display: flex; justify-content: space-between; align-items: flex-end; font-size: 11pt; }
  .dp .sig { text-align: center; min-width: 60mm; } .dp .sig .t { font-weight: 700; color: var(--c); border-bottom: .5mm solid var(--a); margin-bottom: 1mm; }
  .dp .sig img { max-height: 24mm; }
  .dp .qr { display: flex; gap: 2mm; align-items: center; font-size: 7pt; color: #64748b; max-width: 70mm; }
  .dp .qr img { width: 18mm; height: 18mm; }
</style>
<div class="page dp"><div class="frame">
  <div class="head"><div style="width:70mm">{{#if images.logo}}<img src="{{images.logo}}" alt="">{{/if}}</div>
    <div class="inst">{{institution.name}}{{#if institution.approvalRef}}<small>{{institution.approvalRef}}</small>{{/if}}</div>
    <div class="num">N° {{document.number}}</div></div>
  <div class="body">
  <h1>DIPLÔME DE {{result.degree}}</h1>
  <h2>{{enrollment.program}}{{#if enrollment.specialization}} — Option {{enrollment.specialization}}{{/if}}</h2>
  <p>{{#if signatory}}{{signatory.title}} de l’établissement {{institution.name}}{{else}}La direction de l’établissement {{institution.name}}{{/if}},</p>
  <p>vu les résultats des délibérations du jury{{#if result.juryDate}} du {{result.juryDate}}{{/if}}, confère à</p>
  <p class="name">{{student.civility}} {{student.firstName}} {{student.lastName}}</p>
  <p>{{student.born}} le {{student.birthDate}}{{#if student.birthPlace}} à {{student.birthPlace}}{{/if}} — matricule <span class="b">{{student.matricule}}</span></p>
  <p>le diplôme de <span class="b">{{enrollment.program}}</span>{{#if result.mention}}, avec la mention <span class="b">{{result.mention}}</span>{{/if}},</p>
  <p>au titre de l’année académique <span class="b">{{enrollment.academicYear}}</span>, pour en jouir avec les droits et prérogatives qui y sont attachés.</p>
  </div>
  <div class="foot">
    <div class="qr">{{#if images.qr}}<img src="{{images.qr}}" alt="">{{/if}}<div>Vérification :<br>{{document.verificationUrl}}</div></div>
    <div class="sig"><div class="t">{{student.Holder}}</div><div style="height:18mm"></div></div>
    <div class="sig"><div>{{#if institution.city}}Fait à {{institution.city}}, le{{else}}Le{{/if}} {{document.date}}</div>{{#if signatory}}<div class="t">{{signatory.title}}</div>{{#if images.signature}}<img src="{{images.signature}}" alt="">{{/if}}<div>{{signatory.fullName}}</div>{{/if}}</div>
  </div>
</div></div>`;

// ─── Procès-verbal (modèle EDUCORE, en-tête de l'établissement) ────────────────

export interface MinutesData {
  title: string;
  className: string;
  academicYear: string;
  period: string;
  session: string;
  meeting: string;
  location: string;
  ruleName: string;
  jury: { name: string; role: string }[];
  stats: { headcount: number; average: string; min: string; max: string };
  decisions: { label: string; count: number }[];
  rows: {
    rank: string;
    matricule: string;
    name: string;
    average: string;
    finalAverage: string;
    credits: string;
    decision: string;
    mention: string;
    note: string;
  }[];
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function minutesBody(d: MinutesData): string {
  const jury = d.jury.length
    ? `<table><thead><tr><th>Membre du jury</th><th>Qualité</th><th>Signature</th></tr></thead><tbody>${d.jury
        .map(
          (m) =>
            `<tr><td>${esc(m.name)}</td><td>${esc(m.role)}</td><td style="width:45mm"></td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  return `<p>Classe <b>${esc(d.className)}</b> — année académique ${esc(d.academicYear)} — ${esc(d.period)}, ${esc(d.session)}.</p>
  <p>Réunion du jury${d.meeting ? ` le ${esc(d.meeting)}` : ''}${d.location ? `, ${esc(d.location)}` : ''}. Règle de calcul appliquée : ${esc(d.ruleName)}.</p>
  ${jury}
  <p>Effectif : <b>${d.stats.headcount}</b> · moyenne de la classe : <b>${esc(d.stats.average)}</b> · minimum ${esc(d.stats.min)} · maximum ${esc(d.stats.max)}.<br>
  ${d.decisions.map((x) => `${esc(x.label)} : <b>${x.count}</b>`).join(' · ')}</p>
  <table style="font-size:8.5pt"><thead><tr><th>Rang</th><th>Matricule</th><th>Nom et prénom(s)</th><th>Moyenne</th><th>Après jury</th><th>Crédits</th><th>Décision</th><th>Mention</th><th>Observation du jury</th></tr></thead>
  <tbody>${d.rows
    .map(
      (r) =>
        `<tr><td>${esc(r.rank)}</td><td>${esc(r.matricule)}</td><td>${esc(r.name)}</td><td>${esc(r.average)}</td><td>${esc(r.finalAverage)}</td><td>${esc(r.credits)}</td><td>${esc(r.decision)}</td><td>${esc(r.mention)}</td><td>${esc(r.note)}</td></tr>`,
    )
    .join('')}</tbody></table>`;
}

export const DELIBERATION_TEMPLATES: DocumentTemplate<never>[] = [
  {
    key: 'deliberations.transcript_components',
    label: 'Relevé de notes — détail par UE (EF, ES, sessions)',
    title: () => 'Relevé de notes',
    fullPage: true,
    variables: BULLETIN_VARIABLES,
    sample: () => BULLETIN_SAMPLE as never,
    source: { title: 'Relevé de notes — {{period.label}}', body: COMPONENTS_BODY },
  },
  {
    key: 'deliberations.transcript_ranks',
    label: 'Relevé de notes — moyennes, coefficients et rangs',
    title: () => 'Relevé de notes',
    fullPage: true,
    variables: BULLETIN_VARIABLES,
    sample: () => BULLETIN_SAMPLE as never,
    source: { title: 'Relevé de notes — {{period.label}}', body: RANKS_BODY },
  },
  {
    key: 'deliberations.transcript_summary',
    label: 'Bulletin de notes — blocs, résultats de la classe, récapitulatif annuel',
    title: () => 'Bulletin de notes',
    fullPage: true,
    variables: BULLETIN_VARIABLES,
    sample: () => BULLETIN_SAMPLE as never,
    source: { title: 'Bulletin de notes — {{period.label}}', body: SUMMARY_BODY },
  },
  {
    key: 'deliberations.attestation',
    label: 'Attestation de réussite',
    title: () => 'Attestation de réussite',
    fullPage: true,
    signed: true,
    variables: variablesOf(ATTESTATION_SAMPLE),
    sample: () => ATTESTATION_SAMPLE as never,
    source: { title: 'Attestation de réussite', body: ATTESTATION_BODY },
  },
  {
    key: 'deliberations.diploma',
    label: 'Diplôme',
    title: () => 'Diplôme',
    fullPage: true,
    signed: true,
    format: 'A4L',
    variables: variablesOf(DIPLOMA_SAMPLE),
    sample: () => DIPLOMA_SAMPLE as never,
    source: { title: 'Diplôme', body: DIPLOMA_BODY },
  },
  {
    key: 'deliberations.minutes',
    label: 'Procès-verbal de délibération',
    title: (d: never) => (d as MinutesData).title,
    signed: true,
    body: (d: never) => minutesBody(d as MinutesData),
  },
] as DocumentTemplate<never>[];

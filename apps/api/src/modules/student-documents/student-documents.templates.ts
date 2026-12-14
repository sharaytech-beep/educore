import type { DocumentTemplateVariable } from '@educore/validation';
import type { DocumentTemplate } from '../documents/document-generator';

/** Données d'un document délivré à un étudiant (figées dans le registre au moment de l'émission). */
export interface StudentDocumentData {
  student: {
    lastName: string;
    firstName: string;
    fullName: string;
    matricule: string;
    birthDate: string | null;
    /** Date de naissance en chiffres, pour les cases « jour | mois | année » de la carte. */
    birthDay: string | null;
    birthMonth: string | null;
    birthYear: string | null;
    birthPlace: string | null;
    nationality: string | null;
    /** « Monsieur », « Madame » ou « Madame, Monsieur ». */
    civility: string;
    /** « né », « née » ou « né(e) ». */
    born: string;
  };
  enrollment: {
    academicYear: string;
    /** Années de début et de fin de l'année académique (« 2026 », « 2027 »). */
    yearStart: string;
    yearEnd: string;
    program: string;
    level: string;
    className: string | null;
    campus: string | null;
    enrolledOn: string;
    type: string;
  };
  purpose: string | null;
  validUntil: string | null;
  /** Photo embarquée (carte) : jamais figée en base. */
  photoDataUri?: string | null;
}

export const STUDENT_VARIABLES: DocumentTemplateVariable[] = [
  { name: 'student.lastName', label: 'Nom (majuscules)' },
  { name: 'student.firstName', label: 'Prénom(s)' },
  { name: 'student.fullName', label: 'Nom complet' },
  { name: 'student.matricule', label: 'Matricule' },
  { name: 'student.birthDate', label: 'Date de naissance (en lettres)' },
  { name: 'student.birthDay', label: 'Jour de naissance (chiffres)' },
  { name: 'student.birthMonth', label: 'Mois de naissance (chiffres)' },
  { name: 'student.birthYear', label: 'Année de naissance' },
  { name: 'student.birthPlace', label: 'Lieu de naissance' },
  { name: 'student.nationality', label: 'Nationalité' },
  { name: 'student.civility', label: 'Civilité (Monsieur / Madame)' },
  { name: 'student.born', label: '« né » ou « née »' },
  { name: 'enrollment.academicYear', label: 'Année académique' },
  { name: 'enrollment.yearStart', label: 'Année de début (ex. 2026)' },
  { name: 'enrollment.yearEnd', label: 'Année de fin (ex. 2027)' },
  { name: 'enrollment.program', label: 'Formation' },
  { name: 'enrollment.level', label: 'Niveau' },
  { name: 'enrollment.className', label: 'Classe' },
  { name: 'enrollment.campus', label: 'Campus' },
  { name: 'enrollment.enrolledOn', label: 'Date d’inscription (en lettres)' },
  { name: 'enrollment.type', label: 'Inscription ou réinscription' },
  { name: 'purpose', label: 'Motif de la demande' },
  { name: 'validUntil', label: 'Valable jusqu’au (en lettres)' },
  { name: 'photoDataUri', label: 'Photo de l’étudiant (carte)' },
];

export const SAMPLE_DATA: StudentDocumentData = {
  student: {
    lastName: 'DIALLO',
    firstName: 'Fatou',
    fullName: 'DIALLO Fatou',
    matricule: 'ETU2600001',
    birthDate: '14 mars 2005',
    birthDay: '14',
    birthMonth: '03',
    birthYear: '2005',
    birthPlace: 'Thiès',
    nationality: 'Sénégalaise',
    civility: 'Madame',
    born: 'née',
  },
  enrollment: {
    academicYear: '2026-2027',
    yearStart: '2026',
    yearEnd: '2027',
    program: 'Licence en sciences infirmières',
    level: 'Licence 1',
    className: 'L1 groupe A',
    campus: 'Dakar',
    enrolledOn: '2 octobre 2026',
    type: 'Inscription',
  },
  purpose: 'Demande de bourse',
  validUntil: '31 juillet 2027',
  photoDataUri: null,
};

const IDENTITY = `<dl>
  <dt>Nom et prénom(s)</dt><dd>{{student.lastName}} {{student.firstName}}</dd>
  <dt>Matricule</dt><dd>{{student.matricule}}</dd>
  {{#if student.birthDate}}<dt>Date de naissance</dt><dd>{{student.birthDate}}{{#if student.birthPlace}} à {{student.birthPlace}}{{/if}}</dd>{{/if}}
  {{#if student.nationality}}<dt>Nationalité</dt><dd>{{student.nationality}}</dd>{{/if}}
  <dt>Formation</dt><dd>{{enrollment.program}}</dd>
  <dt>Niveau</dt><dd>{{enrollment.level}}</dd>
  {{#if enrollment.className}}<dt>Classe</dt><dd>{{enrollment.className}}</dd>{{/if}}
  <dt>Année académique</dt><dd>{{enrollment.academicYear}}</dd>
</dl>`;

const SIGNATORY_INTRO = `{{#if signatory}}<p>Je soussigné(e), {{signatory.fullName}}, {{signatory.title}} de {{institution.name}}, certifie que :</p>{{else}}<p>La direction de {{institution.name}} certifie que :</p>{{/if}}`;

/**
 * Carte d'étudiant A6 (D-99), recto puis verso. Avec les fonds de l'établissement (Paramètres), les valeurs sont
 * écrites sur les pointillés du modèle vierge, aux positions mesurées en millimètres ; sinon, la même disposition
 * est dessinée aux couleurs de l'établissement. Le verso reste vierge de données : il est tamponné à la main.
 */
const CARD_CSS = `.page { font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; color: #1E0B3D; background: #fff; }
.bg { position: absolute; inset: 0; width: 105mm; height: 148mm; }
.f { position: absolute; height: 5mm; line-height: 5mm; white-space: nowrap; overflow: hidden; font-weight: 700; }
.c { text-align: center; }
.top { font-size: 10pt; } .info { font-size: 9pt; }
.photo { position: absolute; left: 12.2mm; top: 38.4mm; width: 33.8mm; height: 44.4mm; object-fit: cover; }
.draw .band { position: absolute; left: 0; right: 0; top: 0; height: 12mm; color: #fff; font-size: 15pt; font-weight: 700;
  display: flex; align-items: center; justify-content: center; letter-spacing: .02em; }
.draw .logo { position: absolute; left: 11mm; top: 17mm; height: 16mm; max-width: 50mm; object-fit: contain; }
.draw .frame { position: absolute; left: 12.2mm; top: 38.4mm; width: 33.8mm; height: 44.4mm; background: #F4EEFD; border: .3mm solid #e2e8f0; }
.draw .lbl { position: absolute; font-weight: 700; font-size: 11pt; }
.draw .dots { position: absolute; border-bottom: .3mm dotted; height: 0; }
.draw .infos { position: absolute; left: 0; right: 0; top: 90mm; height: 46mm; background: #e5e7eb; }
.draw .ribbon { position: absolute; left: 22mm; right: 22mm; top: 85.5mm; height: 9mm; color: #fff; font-size: 14pt;
  font-weight: 700; display: flex; align-items: center; justify-content: center; border-radius: 1mm; }
.draw .il { position: absolute; font-size: 7.5pt; line-height: 1; color: #111827; }
.draw .sep { position: absolute; width: 1mm; font-size: 9pt; line-height: 1; font-weight: 700; }
.draw .iname { position: absolute; left: 11mm; right: 11mm; top: 20mm; font-size: 13pt; font-weight: 700; }
.draw .site { position: absolute; left: 0; right: 0; bottom: 2.5mm; text-align: center; font-size: 10pt; }
.back { padding: 10mm 9mm; font-size: 9pt; line-height: 1.45; }
.back h2 { font-size: 12pt; margin: 4mm 0 2mm; }
.back .num { position: absolute; left: 9mm; right: 9mm; bottom: 7mm; font-size: 7.5pt; color: #64748b; }`;

/** Champ écrit sur un pointillé : bord gauche, largeur et ligne de base du pointillé, en millimètres. */
const field = (cls: string, x0: number, x1: number, line: number, value: string) =>
  `<div class="f ${cls}" style="left:${x0}mm;width:${(x1 - x0).toFixed(1)}mm;top:${(line - 4.3).toFixed(1)}mm">${value}</div>`;

const CARD_FIELDS = [
  field('top', 49.4, 93.6, 51.6, '{{enrollment.campus}}'),
  field('top c', 49.4, 69.4, 63.6, '{{enrollment.yearStart}}'),
  field('top c', 71.8, 93.9, 63.6, '{{enrollment.yearEnd}}'),
  field('top', 49.4, 93.6, 76, '{{student.matricule}}'),
  field('info', 32.2, 94.1, 102.2, '{{student.lastName}}'),
  field('info', 37, 94.4, 109.3, '{{student.firstName}}'),
  field('info c', 28.9, 36.2, 116.4, '{{student.birthDay}}'),
  field('info c', 38.5, 45.1, 116.4, '{{student.birthMonth}}'),
  field('info c', 48, 56.6, 116.4, '{{student.birthYear}}'),
  field('info', 28.2, 94, 123.6, '{{student.birthPlace}}'),
  field('info', 16.7, 60.5, 130.9, '{{enrollment.program}}'),
  field('info', 73.1, 94.8, 130.9, '{{enrollment.className}}'),
].join('\n');

/** Pointillé de la carte dessinée (sans fond), aux positions du modèle de l'établissement. */
const dots = (x0: number, x1: number, line: number) =>
  `<div class="dots" style="left:${x0}mm;width:${(x1 - x0).toFixed(1)}mm;top:${line}mm;border-color:{{institution.accentColor}}"></div>`;

/** Séparateur « | » entre deux pointillés (année académique, date de naissance). */
const sep = (x: number, line: number) =>
  `<div class="sep" style="left:${x}mm;top:${(line - 3.3).toFixed(1)}mm;color:{{institution.accentColor}}">|</div>`;

/** Libellé posé sur la ligne de son pointillé, puis le pointillé. */
const drawn = (label: string, left: number, x0: number, x1: number, line: number) =>
  `<div class="il" style="top:${(line - 3).toFixed(1)}mm;left:${left}mm">${label}</div>${dots(x0, x1, line)}`;

const CARD_DRAWN = `<div class="draw">
  <div class="band" style="background:{{institution.accentColor}}">CARTE D’ÉTUDIANT(E)</div>
  {{#if images.logo}}<img class="logo" src="{{images.logo}}" alt="">{{else}}<div class="iname" style="color:{{institution.accentColor}}">{{institution.name}}</div>{{/if}}
  <div class="frame"></div>
  <div class="lbl" style="left:49.4mm;top:40mm;color:{{institution.accentColor}}">Campus :</div>
  <div class="dots" style="left:49.4mm;width:44.2mm;top:51.6mm;border-color:{{institution.accentColor}}"></div>
  <div class="lbl" style="left:49.4mm;top:52.5mm;color:{{institution.accentColor}}">Année académique :</div>
  ${dots(49.4, 69.4, 63.6)}${sep(70.3, 63.6)}${dots(71.8, 93.9, 63.6)}
  <div class="lbl" style="left:49.4mm;top:65mm;color:{{institution.accentColor}}">Matricule :</div>
  <div class="dots" style="left:49.4mm;width:44.2mm;top:76mm;border-color:{{institution.accentColor}}"></div>
  <div class="infos"></div>
  <div class="ribbon" style="background:{{institution.accentColor}}">INFORMATIONS</div>
  ${drawn('Nom de l’étudiant(e) :', 7, 32.2, 94.1, 102.2)}
  ${drawn('Prénom(s) de l’étudiant(e) :', 7, 37, 94.4, 109.3)}
  ${drawn('Date de naissance :', 7, 28.9, 36.2, 116.4)}${sep(37.1, 116.4)}${dots(38.5, 45.1, 116.4)}${sep(46.3, 116.4)}${dots(48, 56.6, 116.4)}
  ${drawn('Lieu de naissance :', 7, 28.2, 94, 123.6)}
  ${drawn('Filière :', 7, 16.7, 60.5, 130.9)}
  ${drawn('Classe :', 63, 73.1, 94.8, 130.9)}
  {{#if institution.website}}<div class="site">{{institution.website}}</div>{{/if}}
</div>`;

const CARD_BODY = `<div class="page">
{{#if images.cardFront}}<img class="bg" src="{{images.cardFront}}" alt="">{{else}}${CARD_DRAWN}{{/if}}
{{#if photoDataUri}}<img class="photo" src="{{photoDataUri}}" alt="">{{/if}}
${CARD_FIELDS}
</div>
<div class="page">
{{#if images.cardBack}}<img class="bg" src="{{images.cardBack}}" alt="">{{else}}<div class="back">
  <div class="band" style="position:absolute;left:0;right:0;top:0;height:4mm;background:{{institution.accentColor}}"></div>
  <h2 style="color:{{institution.accentColor}}">{{institution.name}}</h2>
  {{#if institution.address}}<p>{{institution.address}}{{#if institution.city}}, {{institution.city}}{{/if}}</p>{{/if}}
  {{#if institution.phone}}<p>{{institution.phone}}</p>{{/if}}
  {{#if institution.email}}<p>{{institution.email}}</p>{{/if}}
  <p>Cette carte est personnelle. Elle doit être présentée à toute demande et restituée en cas de départ de l’établissement. En cas de perte, prévenez la scolarité.</p>
  {{#if document.number}}<div class="num">N° {{document.number}}{{#if document.verificationUrl}} · Vérification : {{document.verificationUrl}}{{/if}}</div>{{/if}}
</div>{{/if}}
</div>`;

export const STUDENT_TEMPLATES: DocumentTemplate<StudentDocumentData>[] = [
  {
    key: 'students.school_certificate',
    label: 'Certificat de scolarité',
    title: () => 'Certificat de scolarité',
    signed: true,
    variables: STUDENT_VARIABLES,
    sample: () => SAMPLE_DATA,
    source: {
      title: 'Certificat de scolarité',
      body: `${SIGNATORY_INTRO}
${IDENTITY}
<p>{{student.civility}} {{student.lastName}} {{student.firstName}} suit régulièrement les enseignements de notre établissement au titre de l’année académique {{enrollment.academicYear}}.</p>
{{#if purpose}}<p>Le présent certificat est délivré à l’intéressé(e), à sa demande ({{purpose}}), pour servir et valoir ce que de droit.</p>{{else}}<p>Le présent certificat est délivré à l’intéressé(e) pour servir et valoir ce que de droit.</p>{{/if}}
{{#if validUntil}}<p class="ref">Valable jusqu’au {{validUntil}}.</p>{{/if}}`,
    },
  },
  {
    key: 'students.enrollment_certificate',
    label: 'Attestation d’inscription',
    title: () => 'Attestation d’inscription',
    signed: true,
    variables: STUDENT_VARIABLES,
    sample: () => SAMPLE_DATA,
    source: {
      title: 'Attestation d’inscription',
      body: `${SIGNATORY_INTRO.replace('certifie', 'atteste')}
${IDENTITY}
<p>{{student.civility}} {{student.lastName}} {{student.firstName}} est {{student.born}} inscrit(e) dans notre établissement ({{enrollment.type}} du {{enrollment.enrolledOn}}){{#if enrollment.campus}}, campus de {{enrollment.campus}}{{/if}}.</p>
{{#if purpose}}<p>La présente attestation est délivrée à sa demande ({{purpose}}) pour servir et valoir ce que de droit.</p>{{else}}<p>La présente attestation est délivrée pour servir et valoir ce que de droit.</p>{{/if}}`,
    },
  },
  {
    key: 'students.card',
    label: 'Carte d’étudiant',
    title: () => 'Carte d’étudiant',
    fullPage: true,
    format: 'A6',
    cardBackgrounds: true,
    variables: [
      ...STUDENT_VARIABLES,
      { name: 'images.cardFront', label: 'Fond de carte, recto (Paramètres)' },
      { name: 'images.cardBack', label: 'Fond de carte, verso (Paramètres)' },
    ],
    sample: () => SAMPLE_DATA,
    source: { title: 'Carte d’étudiant', body: CARD_BODY, css: CARD_CSS },
  },
];

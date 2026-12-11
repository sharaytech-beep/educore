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
    birthPlace: string | null;
    nationality: string | null;
    /** « Monsieur », « Madame » ou « Madame, Monsieur ». */
    civility: string;
    /** « né », « née » ou « né(e) ». */
    born: string;
  };
  enrollment: {
    academicYear: string;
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
  { name: 'student.birthPlace', label: 'Lieu de naissance' },
  { name: 'student.nationality', label: 'Nationalité' },
  { name: 'student.civility', label: 'Civilité (Monsieur / Madame)' },
  { name: 'student.born', label: '« né » ou « née »' },
  { name: 'enrollment.academicYear', label: 'Année académique' },
  { name: 'enrollment.program', label: 'Formation' },
  { name: 'enrollment.level', label: 'Niveau' },
  { name: 'enrollment.className', label: 'Classe' },
  { name: 'enrollment.campus', label: 'Campus' },
  { name: 'enrollment.enrolledOn', label: 'Date d’inscription (en lettres)' },
  { name: 'enrollment.type', label: 'Inscription ou réinscription' },
  { name: 'purpose', label: 'Motif de la demande' },
  { name: 'validUntil', label: 'Valable jusqu’au (en lettres)' },
];

export const SAMPLE_DATA: StudentDocumentData = {
  student: {
    lastName: 'DIALLO',
    firstName: 'Fatou',
    fullName: 'DIALLO Fatou',
    matricule: 'ETU2600001',
    birthDate: '14 mars 2005',
    birthPlace: 'Thiès',
    nationality: 'Sénégalaise',
    civility: 'Madame',
    born: 'née',
  },
  enrollment: {
    academicYear: '2026-2027',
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
    format: 'card',
    variables: STUDENT_VARIABLES,
    sample: () => SAMPLE_DATA,
    source: {
      title: 'Carte d’étudiant',
      body: `<div class="name">{{student.lastName}} {{student.firstName}}</div>
<dl>
  <dt>Matricule</dt><dd>{{student.matricule}}</dd>
  <dt>Formation</dt><dd>{{enrollment.program}}</dd>
  <dt>Niveau</dt><dd>{{enrollment.level}}</dd>
  <dt>Année</dt><dd>{{enrollment.academicYear}}</dd>
  {{#if validUntil}}<dt>Valide au</dt><dd>{{validUntil}}</dd>{{/if}}
</dl>`,
    },
  },
];

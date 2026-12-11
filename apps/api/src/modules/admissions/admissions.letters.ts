import { Injectable, OnModuleInit } from '@nestjs/common';
import { esc, fcfa, longDate } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';

/** Données communes aux lettres adressées au candidat. */
export interface LetterData {
  number: string | null;
  firstName: string;
  lastName: string;
  sex: string | null;
  campaignTitle: string;
  academicYearName: string;
  programName: string | null;
  levelName: string | null;
  feeAmount: string;
  submittedAt: string | null;
  date?: string | null;
  time?: string | null;
  place?: string | null;
  note?: string | null;
}

export interface AdmittedListData {
  campaignTitle: string;
  academicYearName: string;
  groups: {
    programName: string;
    rows: { number: string | null; lastName: string; firstName: string }[];
  }[];
}

export const LETTER_TEMPLATES = {
  acknowledgement: 'admissions.acknowledgement',
  convocation: 'admissions.convocation',
  admission: 'admissions.admission',
  refusal: 'admissions.refusal',
  admittedList: 'admissions.admitted_list',
} as const;

const civility = (d: LetterData) =>
  d.sex === 'F' ? 'Madame' : d.sex === 'M' ? 'Monsieur' : 'Madame, Monsieur';
const fullName = (d: LetterData) => `${d.firstName} ${d.lastName.toUpperCase()}`;
const program = (d: LetterData) =>
  [d.programName, d.levelName].filter(Boolean).map(esc).join(' — ') || '—';
const note = (d: LetterData) => (d.note ? `<p>${esc(d.note)}</p>` : '');
const reference = (d: LetterData) =>
  `<p class="ref">Dossier n° ${esc(d.number ?? '—')} · ${esc(fullName(d))}</p>`;
const summary = (d: LetterData) => `<dl>
  <dt>Candidat</dt><dd>${esc(fullName(d))}</dd>
  <dt>Numéro de dossier</dt><dd>${esc(d.number ?? '—')}</dd>
  <dt>Campagne</dt><dd>${esc(d.campaignTitle)} (${esc(d.academicYearName)})</dd>
  <dt>Formation demandée</dt><dd>${program(d)}</dd>
</dl>`;

/**
 * Modèles des documents d'admission (prompt 06) : accusé de réception, convocation, lettres d'admission et de
 * refus, liste des admis. Le texte reste sobre et factuel ; le module 08 permettra de les personnaliser.
 */
@Injectable()
export class AdmissionsLetters implements OnModuleInit {
  constructor(private readonly documents: DocumentsService) {}

  onModuleInit(): void {
    this.documents.register({
      key: LETTER_TEMPLATES.acknowledgement,
      title: () => 'Accusé de réception de candidature',
      signed: false,
      body: (d: LetterData, ctx) => `${reference(d)}
        <p>${civility(d)},</p>
        <p>Nous accusons réception de votre dossier de candidature${d.submittedAt ? `, déposé le ${esc(longDate(new Date(d.submittedAt), ctx.institution.timezone))}` : ''}.</p>
        ${summary(d)}
        ${BigInt(d.feeAmount) > 0n ? `<p>Frais de candidature : ${esc(fcfa(d.feeAmount))}.</p>` : ''}
        <p>Votre dossier sera étudié par la commission d’admission. Vous serez informé(e) de chaque étape par e-mail et dans votre espace candidat.</p>
        <p>Cet accusé de réception ne vaut pas admission.</p>`,
    });
    this.documents.register({
      key: LETTER_TEMPLATES.convocation,
      title: () => 'Convocation',
      signed: true,
      body: (d: LetterData, ctx) => `${reference(d)}
        <p>${civility(d)},</p>
        <p>Dans le cadre de l’étude de votre candidature, vous êtes convoqué(e) :</p>
        <dl>
          <dt>Date</dt><dd>${d.date ? esc(longDate(d.date, ctx.institution.timezone)) : 'à préciser'}</dd>
          <dt>Heure</dt><dd>${esc(d.time ?? 'à préciser')}</dd>
          <dt>Lieu</dt><dd>${esc(d.place ?? ctx.institution.addressLine ?? 'à préciser')}</dd>
          <dt>Formation demandée</dt><dd>${program(d)}</dd>
        </dl>
        ${note(d)}
        <p>Munissez-vous de cette convocation et d’une pièce d’identité.</p>`,
    });
    this.documents.register({
      key: LETTER_TEMPLATES.admission,
      title: () => 'Lettre d’admission',
      signed: true,
      body: (d: LetterData) => `${reference(d)}
        <p>${civility(d)},</p>
        <p>Nous avons le plaisir de vous informer que, suite à la délibération de la commission d’admission, vous êtes <strong>admis(e)</strong> en :</p>
        <dl>
          <dt>Formation</dt><dd>${program(d)}</dd>
          <dt>Année académique</dt><dd>${esc(d.academicYearName)}</dd>
        </dl>
        ${note(d)}
        <p>Pour finaliser votre inscription, présentez-vous au service de la scolarité avec les originaux de vos pièces justificatives.</p>
        <p>Nous vous adressons nos sincères félicitations.</p>`,
    });
    this.documents.register({
      key: LETTER_TEMPLATES.refusal,
      title: () => 'Réponse à votre candidature',
      signed: true,
      body: (d: LetterData) => `${reference(d)}
        <p>${civility(d)},</p>
        <p>Nous vous remercions de l’intérêt que vous portez à notre établissement. Après étude de votre dossier pour la formation ${program(d)}, la commission d’admission n’a pas pu donner une suite favorable à votre candidature pour l’année ${esc(d.academicYearName)}.</p>
        ${note(d)}
        <p>Nous vous souhaitons pleine réussite dans la suite de votre parcours.</p>`,
    });
    this.documents.register({
      key: LETTER_TEMPLATES.admittedList,
      title: () => 'Liste des candidats admis',
      signed: true,
      body: (d: AdmittedListData) => `
        <p><strong>${esc(d.campaignTitle)}</strong> — année académique ${esc(d.academicYearName)}</p>
        ${
          d.groups.length === 0
            ? '<p>Aucun candidat admis pour le moment.</p>'
            : d.groups
                .map(
                  (g) => `<h3>${esc(g.programName)} (${g.rows.length})</h3>
          <table><thead><tr><th style="width:12mm">N°</th><th style="width:40mm">Dossier</th><th>Nom</th><th>Prénom(s)</th></tr></thead><tbody>
          ${g.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.number ?? '')}</td><td>${esc(r.lastName.toUpperCase())}</td><td>${esc(r.firstName)}</td></tr>`).join('')}
          </tbody></table>`,
                )
                .join('')
        }`,
    });
  }
}

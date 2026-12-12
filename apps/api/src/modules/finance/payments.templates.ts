import { amountInWords, formatFcfa } from '@educore/shared';
import type { DocumentTemplate } from '../documents/document-generator';

export interface ReceiptPdfData {
  reference: string;
  paidOn: string;
  student: { name: string; matricule: string };
  payerName: string | null;
  /** Montants en nombres : les données d'un document émis sont figées en JSON. */
  amount: number;
  methodLabel: string;
  externalReference: string | null;
  allocations: { invoiceNumber: string; amount: number; balanceAfter: number }[];
  credit: number;
  receivedBy: string | null;
  cashRegister: string | null;
  footer: string | null;
}

export interface CashJournalPdfData {
  registerName: string;
  status: 'open' | 'closed';
  openedAt: string;
  openedBy: string | null;
  closedAt: string | null;
  closedBy: string | null;
  openingFloat: bigint;
  rows: { at: string; reference: string; kind: string; label: string; amount: bigint }[];
  receipts: bigint;
  outflows: bigint;
  expected: bigint;
  counted: bigint | null;
  difference: bigint | null;
  note: string | null;
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const date = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC' });
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', {
    timeZone: 'Africa/Dakar',
    dateStyle: 'short',
    timeStyle: 'short',
  });
const money = (v: bigint | number) => esc(formatFcfa(v));

const STYLE = `<style>
  .muted{color:#64748B;font-size:9pt}
  .num{text-align:right;white-space:nowrap}
  .rc-head{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:5mm}
  .box{border:1px solid #CBD5E1;border-radius:2mm;padding:3mm 4mm;min-width:70mm}
  .amount{border:2px solid #1E0B3D;border-radius:2mm;padding:4mm 5mm;margin:4mm 0 5mm;display:flex;justify-content:space-between;align-items:center}
  .amount .fig{font-size:16pt;font-weight:700;color:#1E0B3D;white-space:nowrap}
  .amount .words{font-style:italic;max-width:110mm}
  .totals{width:90mm;margin-left:auto}
  .totals th{text-align:left;background:none;color:#1E0B3D}
  .neg{color:#DC2626}
</style>`;

function receiptBody(d: ReceiptPdfData): string {
  const allocations =
    d.allocations.length > 0
      ? `<table><thead><tr><th>Facture réglée</th><th class="num">Montant affecté</th><th class="num">Reste dû après paiement</th></tr></thead>
         <tbody>${d.allocations
           .map(
             (a) =>
               `<tr><td>${esc(a.invoiceNumber)}</td><td class="num">${money(a.amount)}</td><td class="num">${money(a.balanceAfter)}</td></tr>`,
           )
           .join('')}</tbody></table>`
      : '';
  return `${STYLE}
  <div class="rc-head">
    <div>
      <div class="muted">Date du paiement : ${date(d.paidOn)}</div>
      <div class="muted">Mode : ${esc(d.methodLabel)}${d.externalReference ? ` · Réf. ${esc(d.externalReference)}` : ''}</div>
      ${d.cashRegister ? `<div class="muted">Caisse : ${esc(d.cashRegister)}</div>` : ''}
    </div>
    <div class="box"><div class="muted">Reçu de</div><b>${esc(d.payerName ?? d.student.name)}</b>
      ${d.payerName ? `<br><span class="muted">Pour l’étudiant ${esc(d.student.name)}</span>` : ''}
      <br>Matricule ${esc(d.student.matricule)}</div>
  </div>
  <div class="amount">
    <div class="words">Arrêté le présent reçu à la somme de <b>${esc(amountInWords(d.amount))} francs CFA</b>.</div>
    <div class="fig">${money(d.amount)}</div>
  </div>
  ${allocations}
  ${d.credit > 0 ? `<p><b>Trop-perçu porté au crédit de l’étudiant :</b> ${money(d.credit)}</p>` : ''}
  <p class="muted">${d.receivedBy ? `Encaissé par ${esc(d.receivedBy)}. ` : ''}Montants en francs CFA (XOF), sans décimales.${d.footer ? `<br>${esc(d.footer)}` : ''}</p>`;
}

function journalBody(d: CashJournalPdfData): string {
  return `${STYLE}
  <div class="rc-head">
    <div>
      <div><b>${esc(d.registerName)}</b> — ${d.status === 'open' ? 'session ouverte' : 'session clôturée'}</div>
      <div class="muted">Ouverture : ${dateTime(d.openedAt)}${d.openedBy ? ` par ${esc(d.openedBy)}` : ''}</div>
      ${d.closedAt ? `<div class="muted">Clôture : ${dateTime(d.closedAt)}${d.closedBy ? ` par ${esc(d.closedBy)}` : ''}</div>` : ''}
    </div>
    <div class="box"><div class="muted">Fond de caisse</div><b>${money(d.openingFloat)}</b></div>
  </div>
  <table><thead><tr><th>Heure</th><th>Pièce</th><th>Nature</th><th>Libellé</th><th class="num">Entrée</th><th class="num">Sortie</th></tr></thead>
  <tbody>${
    d.rows.length === 0
      ? '<tr><td colspan="6" class="muted">Aucun mouvement.</td></tr>'
      : d.rows
          .map(
            (r) =>
              `<tr><td>${dateTime(r.at)}</td><td>${esc(r.reference)}</td><td>${esc(r.kind)}</td><td>${esc(r.label)}</td>
               <td class="num">${r.amount > 0n ? money(r.amount) : ''}</td><td class="num">${r.amount < 0n ? money(-r.amount) : ''}</td></tr>`,
          )
          .join('')
  }</tbody></table>
  <table class="totals"><tbody>
    <tr><th>Fond de caisse</th><td class="num">${money(d.openingFloat)}</td></tr>
    <tr><th>Entrées</th><td class="num">${money(d.receipts)}</td></tr>
    <tr><th>Sorties</th><td class="num">− ${money(d.outflows)}</td></tr>
    <tr><th>Montant attendu</th><td class="num"><b>${money(d.expected)}</b></td></tr>
    ${d.counted !== null ? `<tr><th>Montant compté</th><td class="num"><b>${money(d.counted)}</b></td></tr>` : ''}
    ${d.difference !== null ? `<tr><th>Écart</th><td class="num ${d.difference !== 0n ? 'neg' : ''}"><b>${d.difference > 0n ? '+ ' : ''}${money(d.difference)}</b></td></tr>` : ''}
  </tbody></table>
  ${d.note ? `<p><b>Observation de clôture :</b> ${esc(d.note)}</p>` : ''}
  <p class="muted">Montants en francs CFA (XOF), sans décimales.</p>`;
}

export const PAYMENT_TEMPLATES = [
  {
    key: 'finance.receipt',
    label: 'Reçu de paiement',
    title: (d: ReceiptPdfData) => `Reçu de paiement ${d.reference}`,
    body: (d: ReceiptPdfData) => receiptBody(d),
  },
  {
    key: 'finance.cash_journal',
    label: 'Journal de caisse',
    title: (d: CashJournalPdfData) => `Journal de caisse — ${d.registerName}`,
    body: (d: CashJournalPdfData) => journalBody(d),
  },
] as unknown as DocumentTemplate<never>[];

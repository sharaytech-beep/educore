import { formatFcfa } from '@educore/shared';
import type { DocumentTemplate } from '../documents/document-generator';

export interface InvoicePdfData {
  kind: 'invoice' | 'credit_note';
  number: string;
  draft: boolean;
  issueDate: string | null;
  status: string;
  label: string | null;
  student: { name: string; matricule: string };
  payer: { name: string; contact: string; address: string | null } | null;
  academicYear: string | null;
  creditedNumber: string | null;
  reason: string | null;
  lines: { label: string; quantity: number; unitAmount: bigint; amount: bigint }[];
  installments: { label: string; dueDate: string; amount: bigint; remaining: bigint }[];
  total: bigint;
  paid: bigint;
  credited: bigint;
  balance: bigint;
  footer: string | null;
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const date = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC' }) : '—';

const money = (v: bigint) => esc(formatFcfa(v));

function invoiceBody(d: InvoicePdfData): string {
  const credit = d.kind === 'credit_note';
  const title = credit ? 'AVOIR' : 'FACTURE';
  const to = d.payer
    ? `<b>${esc(d.payer.name)}</b><br>${d.payer.address ? `${esc(d.payer.address)}<br>` : ''}${esc(d.payer.contact)}<br>
       <span class="muted">Prise en charge des frais de ${esc(d.student.name)} (matricule ${esc(d.student.matricule)})</span>`
    : `<b>${esc(d.student.name)}</b><br>Matricule ${esc(d.student.matricule)}`;
  const lines = d.lines
    .map(
      (l) =>
        `<tr><td>${esc(l.label)}</td><td class="num">${l.quantity}</td><td class="num">${money(l.unitAmount)}</td><td class="num">${money(l.amount)}</td></tr>`,
    )
    .join('');
  const schedule =
    !credit && d.installments.length > 0
      ? `<h3>Échéancier</h3>
  <table><thead><tr><th>Échéance</th><th>Date limite</th><th class="num">Montant</th><th class="num">Reste à payer</th></tr></thead>
  <tbody>${d.installments
    .map(
      (i) =>
        `<tr><td>${esc(i.label)}</td><td>${date(i.dueDate)}</td><td class="num">${money(i.amount)}</td><td class="num">${d.draft ? '—' : money(i.remaining)}</td></tr>`,
    )
    .join('')}</tbody></table>`
      : '';
  const totals = credit
    ? `<tr><th>Montant de l’avoir</th><td class="num"><b>${money(d.total)}</b></td></tr>`
    : `<tr><th>Total</th><td class="num"><b>${money(d.total)}</b></td></tr>
       ${d.credited > 0n ? `<tr><th>Avoirs</th><td class="num">− ${money(d.credited)}</td></tr>` : ''}
       ${d.paid > 0n ? `<tr><th>Déjà réglé</th><td class="num">− ${money(d.paid)}</td></tr>` : ''}
       ${d.draft ? '' : `<tr><th>Reste dû</th><td class="num"><b>${money(d.balance)}</b></td></tr>`}`;
  return `<style>
    .inv-head{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6mm}
    .inv-title{font-size:20pt;font-weight:700;color:#142B4A;letter-spacing:1px}
    .muted{color:#64748B;font-size:9pt}
    .box{border:1px solid #CBD5E1;border-radius:2mm;padding:3mm 4mm;min-width:70mm}
    .num{text-align:right;white-space:nowrap}
    .totals{width:80mm;margin-left:auto;margin-top:4mm}
    .totals th{text-align:left;background:none;color:#142B4A}
    .draft{color:#DC2626;font-weight:700;font-size:12pt}
    h3{color:#142B4A;font-size:11pt;margin:6mm 0 2mm}
  </style>
  <div class="inv-head">
    <div>
      <div class="inv-title">${title}</div>
      <div>N° <b>${esc(d.number)}</b></div>
      <div class="muted">Date : ${date(d.issueDate)}${d.academicYear ? ` · Année académique ${esc(d.academicYear)}` : ''}</div>
      ${credit && d.creditedNumber ? `<div class="muted">Sur la facture n° ${esc(d.creditedNumber)}</div>` : ''}
      ${d.draft ? '<div class="draft">BROUILLON — sans valeur comptable</div>' : ''}
    </div>
    <div class="box"><div class="muted">Facturé à</div>${to}</div>
  </div>
  ${d.label ? `<p><b>Objet :</b> ${esc(d.label)}</p>` : ''}
  ${credit && d.reason ? `<p><b>Motif :</b> ${esc(d.reason)}</p>` : ''}
  <table><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Montant</th></tr></thead>
  <tbody>${lines}</tbody></table>
  <table class="totals"><tbody>${totals}</tbody></table>
  ${schedule}
  <p class="muted" style="margin-top:6mm">Montants en francs CFA (XOF), sans décimales.${d.footer ? `<br>${esc(d.footer)}` : ''}</p>`;
}

export const FINANCE_TEMPLATES = [
  {
    key: 'finance.invoice',
    label: 'Facture et avoir',
    title: (d: InvoicePdfData) =>
      d.kind === 'credit_note' ? `Avoir ${d.number}` : `Facture ${d.number}`,
    body: (d: InvoicePdfData) => invoiceBody(d),
  },
] as unknown as DocumentTemplate<never>[];

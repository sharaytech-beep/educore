import { Injectable } from '@nestjs/common';
import { ApiException } from '../../core/errors/api-exception';
import { SettingsService } from '../institution/settings.service';
import { SignatoriesService } from '../institution/signatories.service';
import {
  esc,
  longDate,
  type DocumentContext,
  type DocumentGenerator,
  type DocumentRequest,
  type DocumentTemplate,
  type GeneratedDocument,
} from './document-generator';
import { PdfRenderer } from './pdf-renderer';

/** Lignes d'un tableau à exporter en PDF : valeurs déjà mises en forme (dates, montants). */
export interface TableDocument {
  title: string;
  subtitle?: string | null;
  columns: string[];
  rows: (string | number | null)[][];
}

/** Au-delà, l'export PDF est refusé (il resterait lisible en Excel). */
export const MAX_PDF_ROWS = 2_000;

const TABLE_TEMPLATE = 'common.table';

const dataUri = (content: { buffer: Buffer; mimeType: string } | null) =>
  content ? `data:${content.mimeType};base64,${content.buffer.toString('base64')}` : null;

/** Générateur de documents PDF sur papier à en-tête de l'établissement (contrat public du module 08). */
@Injectable()
export class DocumentsService implements DocumentGenerator {
  private readonly templates = new Map<string, DocumentTemplate>();

  constructor(
    private readonly renderer: PdfRenderer,
    private readonly settings: SettingsService,
    private readonly signatories: SignatoriesService,
  ) {
    this.register({
      key: TABLE_TEMPLATE,
      title: (d: TableDocument) => d.title,
      body: (d: TableDocument, ctx) => `
        ${d.subtitle ? `<p class="ref" style="text-align:left">${esc(d.subtitle)}</p>` : ''}
        <table style="font-size:${d.columns.length > 6 ? '8.5pt' : '9.5pt'}">
          <thead><tr>${d.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${
            d.rows.length === 0
              ? `<tr><td colspan="${d.columns.length}">Aucune ligne.</td></tr>`
              : d.rows
                  .map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`)
                  .join('')
          }</tbody>
        </table>
        <p class="ref">${d.rows.length} ligne(s) · édité le ${esc(longDate(ctx.issuedOn, ctx.institution.timezone))}</p>`,
    });
  }

  register(template: DocumentTemplate<never>): void {
    this.templates.set(template.key, template as unknown as DocumentTemplate);
  }

  async context(): Promise<DocumentContext> {
    const institution = await this.settings.get();
    const logo = await this.settings.image('logo').catch(() => null);
    const signatory = (await this.signatories.list()).find((s) => s.isActive) ?? null;
    const signature = signatory?.signatureUrl
      ? await this.signatories.file(signatory.id, 'signature').catch(() => null)
      : null;
    return {
      institution,
      logoDataUri: dataUri(logo),
      signatory: signatory
        ? {
            fullName: signatory.fullName,
            title: signatory.title,
            signatureDataUri: dataUri(signature),
          }
        : null,
      issuedOn: new Date(),
    };
  }

  async generate<D>(request: DocumentRequest<D>): Promise<GeneratedDocument> {
    const template = this.templates.get(request.template);
    if (!template) {
      throw new ApiException(
        500,
        'TEMPLATE_MISSING',
        `Modèle de document inconnu : ${request.template}.`,
      );
    }
    const context = await this.context();
    const html = layout(template, request.data as Record<string, unknown>, context);
    const buffer = await this.renderer.render(html, template.format ?? 'A4');
    return { buffer, fileName: request.fileName, mimeType: 'application/pdf' };
  }

  /** Export PDF d'un tableau (listes du back-office, CLAUDE.md §8), sur papier à en-tête. */
  table(doc: TableDocument & { fileName: string }): Promise<GeneratedDocument> {
    return this.generate({ template: TABLE_TEMPLATE, data: doc, fileName: doc.fileName });
  }

  /** HTML complet d'un document (aperçu et tests). */
  async html<D>(request: DocumentRequest<D>): Promise<string> {
    const template = this.templates.get(request.template);
    if (!template) throw new Error(`Modèle inconnu : ${request.template}`);
    return layout(template, request.data as Record<string, unknown>, await this.context());
  }
}

function layout(
  template: DocumentTemplate,
  data: Record<string, unknown>,
  ctx: DocumentContext,
): string {
  const i = ctx.institution;
  const primary = i.brandPrimaryColor ?? '#142B4A';
  const address = [i.addressLine, i.city].filter(Boolean).join(', ');
  const contacts = [i.phone, i.email, i.website].filter(Boolean).join(' · ');
  const legal = [
    i.legalStatus,
    i.approvalRef && `Agrément ${i.approvalRef}`,
    i.ninea && `NINEA ${i.ninea}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const signature =
    template.signed && ctx.signatory
      ? `<div class="sign">
           <p>Fait à ${esc(i.city ?? '')}, le ${esc(longDate(ctx.issuedOn, i.timezone))}</p>
           <p class="sign-title">${esc(ctx.signatory.title)}</p>
           ${ctx.signatory.signatureDataUri ? `<img class="sign-img" src="${ctx.signatory.signatureDataUri}" alt="">` : '<div class="sign-space"></div>'}
           <p class="sign-name">${esc(ctx.signatory.fullName)}</p>
         </div>`
      : '';
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(template.title(data))}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #1f2937; }
  .page { min-height: 297mm; padding: 16mm 18mm 26mm; position: relative; }
  header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid ${esc(primary)}; padding-bottom: 10px; }
  header img { height: 58px; max-width: 160px; object-fit: contain; }
  header .name { font-size: 15pt; font-weight: 700; color: ${esc(primary)}; }
  header .sub { font-size: 9pt; color: #64748b; }
  h1 { font-size: 16pt; color: ${esc(primary)}; text-align: center; margin: 22px 0 18px; text-transform: uppercase; letter-spacing: .04em; }
  p { line-height: 1.5; margin: 0 0 10px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 10pt; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f3f5f9; color: #142b4a; }
  dl { display: grid; grid-template-columns: 52mm 1fr; gap: 4px 10px; margin: 8px 0 14px; }
  dt { color: #64748b; } dd { margin: 0; font-weight: 600; }
  .ref { text-align: right; font-size: 9.5pt; color: #64748b; margin-top: 8px; }
  .sign { margin: 28px 0 0 auto; width: 75mm; text-align: center; }
  .sign-title { font-weight: 700; margin-top: 12px; }
  .sign-img { height: 26mm; object-fit: contain; }
  .sign-space { height: 22mm; }
  .sign-name { font-weight: 700; }
  footer { position: absolute; bottom: 10mm; left: 18mm; right: 18mm; border-top: 1px solid #cbd5e1; padding-top: 5px; font-size: 8pt; color: #64748b; text-align: center; }
</style></head>
<body><div class="page">
  <header>
    ${ctx.logoDataUri ? `<img src="${ctx.logoDataUri}" alt="">` : ''}
    <div>
      <div class="name">${esc(i.officialName ?? i.name)}</div>
      ${address ? `<div class="sub">${esc(address)}</div>` : ''}
      ${contacts ? `<div class="sub">${esc(contacts)}</div>` : ''}
    </div>
  </header>
  <h1>${esc(template.title(data))}</h1>
  ${template.body(data, ctx)}
  ${signature}
  <footer>${esc(legal || i.officialName || i.name)}</footer>
</div></body></html>`;
}

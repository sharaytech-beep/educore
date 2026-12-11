import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DocumentTemplate as DocumentTemplateRow, Prisma } from '@educore/database';
import { toDataURL } from 'qrcode';
import { AuditService } from '../../core/audit/audit.service';
import { currentInstitutionId, currentUserId } from '../../core/common';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { ApiException } from '../../core/errors/api-exception';
import { StorageService } from '../../core/storage/storage.service';
import { NumberingService } from '../institution/numbering.service';
import { SettingsService } from '../institution/settings.service';
import { SignatoriesService } from '../institution/signatories.service';
import { DocumentsAudit } from './documents.permissions';
import { DocumentsRepository } from './documents.repository';
import {
  esc,
  longDate,
  type DocumentContext,
  type DocumentGenerator,
  type DocumentRequest,
  type DocumentTemplate,
  type DocumentVerification,
  type GeneratedDocument,
  type IssuedDocument,
  type IssueRequest,
} from './document-generator';
import { PdfRenderer } from './pdf-renderer';
import { renderSource } from './template-language';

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

/** Alphabet des codes de vérification : sans 0/O ni 1/I/L, pour une saisie à la main sans ambiguïté. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** 20 caractères parmi 31 : environ 99 bits d'aléa, non énumérable (D-31). */
const CODE_LENGTH = 20;

export function verificationCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

export const VERIFICATION_CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

const dataUri = (content: { buffer: Buffer; mimeType: string } | null) =>
  content ? `data:${content.mimeType};base64,${content.buffer.toString('base64')}` : null;

/** Données figées en base : sans les images embarquées (photo…), déjà présentes dans le PDF. */
function frozen(data: unknown): Prisma.InputJsonValue {
  return JSON.parse(
    JSON.stringify(data, (key, value: unknown) => (key.endsWith('DataUri') ? undefined : value)),
  ) as Prisma.InputJsonValue;
}

/**
 * Moteur de documents du module 08 (contrat public `DocumentGenerator`) : papier à en-tête de l'établissement,
 * modèles personnalisables (D-30), émission de documents officiels numérotés et vérifiables (D-31), cartes CR80.
 */
@Injectable()
export class DocumentsService implements DocumentGenerator {
  private readonly templates = new Map<string, DocumentTemplate>();

  constructor(
    private readonly renderer: PdfRenderer,
    private readonly settings: SettingsService,
    private readonly signatories: SignatoriesService,
    private readonly repository: DocumentsRepository,
    private readonly numbering: NumberingService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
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

  /** Modèles personnalisables (ceux qui déclarent un texte par défaut). */
  customizable(): DocumentTemplate[] {
    return [...this.templates.values()].filter((t) => t.source);
  }

  template(key: string): DocumentTemplate | undefined {
    return this.templates.get(key);
  }

  verificationUrl(code: string): string {
    return `${this.env.APP_URL.replace(/\/$/, '')}/verifier/${code}`;
  }

  async context(verification: DocumentVerification | null = null): Promise<DocumentContext> {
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
      verification,
    };
  }

  private known(key: string): DocumentTemplate {
    const template = this.templates.get(key);
    if (!template) {
      throw new ApiException(500, 'TEMPLATE_MISSING', `Modèle de document inconnu : ${key}.`);
    }
    return template;
  }

  /** Personnalisation de l'établissement, s'il en a une pour ce modèle. */
  private async override(template: DocumentTemplate): Promise<DocumentTemplateRow | null> {
    return template.source ? this.repository.findTemplate(template.key) : null;
  }

  async generate<D>(request: DocumentRequest<D>): Promise<GeneratedDocument> {
    const template = this.known(request.template);
    const html = this.compose(
      template,
      await this.override(template),
      request.data as Record<string, unknown>,
      await this.context(),
    );
    const buffer = await this.renderer.render(html, template.format ?? 'A4');
    return { buffer, fileName: request.fileName, mimeType: 'application/pdf' };
  }

  /**
   * Émet un document officiel : numéro de la séquence « document », code de vérification aléatoire et QR, rendu
   * PDF, stockage, puis ligne du registre avec les données figées et l'empreinte SHA-256 du fichier.
   */
  async issue<D>(request: IssueRequest<D>): Promise<IssuedDocument> {
    const template = this.known(request.template);
    const override = await this.override(template);
    const number = request.number ?? (await this.numbering.next('document'));
    const code = verificationCode();
    const url = this.verificationUrl(code);
    const context = await this.context({ number, url, qrDataUri: await qr(url) });
    const data = request.data as Record<string, unknown>;
    const html = this.compose(template, override, data, context);
    const buffer = await this.renderer.render(html, template.format ?? 'A4');
    const file = await this.storage.saveGenerated(buffer, {
      purpose: 'generated_document',
      fileName: request.fileName,
      mimeType: 'application/pdf',
    });
    const row = await this.repository.createDocument({
      institutionId: currentInstitutionId(),
      number,
      templateKey: template.key,
      templateVersion: override?.version ?? null,
      title: this.title(template, override, data, context),
      studentId: request.studentId ?? null,
      holderName: request.holderName,
      data: frozen(request.data),
      fileId: file.id,
      sha256: file.sha256,
      verificationCode: code,
      validUntil: request.validUntil ? new Date(`${request.validUntil}T00:00:00.000Z`) : null,
      batchId: request.batchId ?? null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: DocumentsAudit.documentIssued,
      entity: 'document',
      entityId: row.id,
      after: { number, templateKey: template.key, holderName: request.holderName },
    });
    return {
      id: row.id,
      number,
      verificationCode: code,
      verificationUrl: url,
      sha256: file.sha256,
      file: { buffer, fileName: request.fileName, mimeType: 'application/pdf' },
    };
  }

  /** Aperçu d'un modèle (texte enregistré ou en cours de modification) sur des données d'exemple, marqué SPÉCIMEN. */
  async preview(
    key: string,
    source?: { title: string; body: string; css?: string | null },
  ): Promise<GeneratedDocument> {
    const template = this.known(key);
    if (!template.source || !template.sample) {
      throw new ApiException(404, 'NOT_FOUND', 'Ce modèle n’est pas personnalisable.');
    }
    const override = source
      ? ({ ...source, css: source.css ?? null, version: 0 } as unknown as DocumentTemplateRow)
      : await this.override(template);
    const url = this.verificationUrl('SPECIMEN');
    const context = await this.context({
      number: 'SPÉCIMEN',
      url,
      qrDataUri: await qr(url),
    });
    const html = this.compose(template, override, template.sample() as never, context, true);
    const buffer = await this.renderer.render(html, template.format ?? 'A4');
    return { buffer, fileName: `apercu-${key}.pdf`, mimeType: 'application/pdf' };
  }

  /**
   * Planche A4 de cartes à imprimer (recto) : 10 cartes CR80 par page, avec repères de coupe. Les cartes ont
   * déjà été émises une à une (chacune a son numéro et son code de vérification).
   */
  async cardSheet(
    key: string,
    cards: { data: Record<string, unknown>; verification: DocumentVerification }[],
  ): Promise<Buffer> {
    const template = this.known(key);
    const override = await this.override(template);
    const base = await this.context();
    const fronts = cards.map((c) =>
      this.cardFront(template, override, c.data, { ...base, verification: c.verification }),
    );
    const pages: string[] = [];
    for (let i = 0; i < fronts.length; i += 10) {
      pages.push(
        `<div class="sheet">${fronts
          .slice(i, i + 10)
          .map((f) => `<div class="slot">${f}</div>`)
          .join('')}</div>`,
      );
    }
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Cartes</title>
      <style>
        @page { size: A4; margin: 0; }
        body { margin: 0; }
        .sheet { width: 210mm; height: 297mm; padding: 13.5mm 17mm; box-sizing: border-box;
                 display: grid; grid-template-columns: 85.6mm 85.6mm; grid-auto-rows: 54mm; gap: 0 4mm;
                 page-break-after: always; }
        .slot { outline: 0.2mm dashed #94a3b8; }
        ${cardCss(base.institution.brandPrimaryColor)}
        ${override?.css ?? template.source?.css ?? ''}
      </style></head><body>${pages.join('')}</body></html>`;
    return this.renderer.render(html, 'A4');
  }

  /** Export PDF d'un tableau (listes du back-office, CLAUDE.md §8), sur papier à en-tête. */
  /**
   * Fichier d'impression d'un lot de documents « page entière » déjà émis (relevés d'une classe) : chaque page
   * garde son numéro et son QR de vérification. Rien n'est enregistré.
   */
  async printSheet(
    key: string,
    items: { data: Record<string, unknown>; number: string; url: string }[],
    fileName: string,
  ): Promise<GeneratedDocument> {
    const template = this.known(key);
    if (!template.fullPage)
      throw new Error(`Le modèle ${key} n'est pas un modèle « page entière ».`);
    const override = await this.override(template);
    const base = await this.context();
    const bodies: string[] = [];
    for (const item of items) {
      const ctx = {
        ...base,
        verification: { number: item.number, url: item.url, qrDataUri: await qr(item.url) },
      };
      bodies.push(this.body(template, override, item.data, ctx));
    }
    const html = fullPage(
      this.title(template, override, items[0]?.data ?? {}, base),
      bodies.join('\n'),
      override?.css ?? template.source?.css ?? '',
      false,
    );
    return {
      buffer: await this.renderer.render(html, 'A4'),
      fileName,
      mimeType: 'application/pdf',
    };
  }

  table(doc: TableDocument & { fileName: string }): Promise<GeneratedDocument> {
    return this.generate({ template: TABLE_TEMPLATE, data: doc, fileName: doc.fileName });
  }

  /** HTML complet d'un document (aperçu et tests). */
  async html<D>(request: DocumentRequest<D>): Promise<string> {
    const template = this.known(request.template);
    return this.compose(
      template,
      await this.override(template),
      request.data as Record<string, unknown>,
      await this.context(),
    );
  }

  // ─── Rendu ───────────────────────────────────────────────────────────────────

  /** Variables communes ajoutées aux données d'un modèle personnalisable. */
  private variables(data: Record<string, unknown>, ctx: DocumentContext) {
    const i = ctx.institution;
    return {
      ...data,
      institution: {
        name: i.officialName ?? i.name,
        acronym: i.acronym,
        city: i.city,
        address: i.addressLine,
        phone: i.phone,
        email: i.email,
        website: i.website,
        legalStatus: i.legalStatus,
        approvalRef: i.approvalRef,
        color: i.brandPrimaryColor ?? '#142B4A',
        accentColor: i.brandAccentColor ?? '#2563EB',
      },
      images: {
        logo: ctx.logoDataUri ?? '',
        signature: ctx.signatory?.signatureDataUri ?? '',
        qr: ctx.verification?.qrDataUri ?? '',
      },
      document: {
        number: ctx.verification?.number ?? '',
        date: longDate(ctx.issuedOn, i.timezone),
        verificationUrl: ctx.verification?.url ?? '',
      },
      signatory: ctx.signatory
        ? { fullName: ctx.signatory.fullName, title: ctx.signatory.title }
        : null,
    };
  }

  private title(
    template: DocumentTemplate,
    override: DocumentTemplateRow | null,
    data: Record<string, unknown>,
    ctx: DocumentContext,
  ): string {
    const source = override?.title ?? template.source?.title;
    return source ? renderSource(source, this.variables(data, ctx)) : template.title(data);
  }

  private body(
    template: DocumentTemplate,
    override: DocumentTemplateRow | null,
    data: Record<string, unknown>,
    ctx: DocumentContext,
  ): string {
    const source = override?.body ?? template.source?.body;
    if (source) return renderSource(source, this.variables(data, ctx));
    return template.body ? template.body(data, ctx) : '';
  }

  private compose(
    template: DocumentTemplate,
    override: DocumentTemplateRow | null,
    data: Record<string, unknown>,
    ctx: DocumentContext,
    specimen = false,
  ): string {
    const css = override?.css ?? template.source?.css ?? '';
    if (template.format === 'card') {
      return cardPage(
        this.cardFront(template, override, data, ctx),
        cardBack(ctx),
        ctx.institution.brandPrimaryColor,
        css,
        specimen,
      );
    }
    if (template.fullPage) {
      return fullPage(
        this.title(template, override, data, ctx),
        this.body(template, override, data, ctx),
        css,
        specimen,
      );
    }
    return layout(
      this.title(template, override, data, ctx),
      this.body(template, override, data, ctx),
      !!template.signed,
      ctx,
      css,
      specimen,
    );
  }

  private cardFront(
    template: DocumentTemplate,
    override: DocumentTemplateRow | null,
    data: Record<string, unknown>,
    ctx: DocumentContext,
  ): string {
    const i = ctx.institution;
    const photo = typeof data.photoDataUri === 'string' ? data.photoDataUri : null;
    return `<div class="card">
      <div class="card-head">
        ${ctx.logoDataUri ? `<img src="${ctx.logoDataUri}" alt="">` : ''}
        <div><div class="card-inst">${esc(i.officialName ?? i.name)}</div>
        <div class="card-kind">${esc(this.title(template, override, data, ctx))}</div></div>
      </div>
      <div class="card-main">
        <div class="card-photo">${photo ? `<img src="${photo}" alt="">` : '<span>Photo</span>'}</div>
        <div class="card-body">${this.body(template, override, data, ctx)}</div>
        ${ctx.verification ? `<img class="card-qr" src="${ctx.verification.qrDataUri}" alt="">` : ''}
      </div>
    </div>`;
  }
}

async function qr(url: string): Promise<string> {
  return toDataURL(url, { margin: 0, width: 300, errorCorrectionLevel: 'M' });
}

const SPECIMEN_CSS = `.specimen { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
  font-size: 64pt; font-weight: 700; color: rgba(220, 38, 38, .12); transform: rotate(-30deg); pointer-events: none; }`;

/** Page A4 sans en-tête : le modèle de l'établissement construit toute la page (D-53). */
function fullPage(title: string, body: string, css: string, specimen: boolean): string {
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; color: #1f2937; }
  .page { width: 210mm; min-height: 297mm; padding: 12mm 14mm; position: relative; page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  table { border-collapse: collapse; }
  p { margin: 0 0 8px; line-height: 1.45; }
  ${specimen ? SPECIMEN_CSS : ''}
  ${css}
</style></head>
<body>${specimen ? '<div class="specimen">SPÉCIMEN</div>' : ''}${body}</body></html>`;
}

function layout(
  title: string,
  body: string,
  signed: boolean,
  ctx: DocumentContext,
  css: string,
  specimen: boolean,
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
    signed && ctx.signatory
      ? `<div class="sign">
           <p>Fait à ${esc(i.city ?? '')}, le ${esc(longDate(ctx.issuedOn, i.timezone))}</p>
           <p class="sign-title">${esc(ctx.signatory.title)}</p>
           ${ctx.signatory.signatureDataUri ? `<img class="sign-img" src="${ctx.signatory.signatureDataUri}" alt="">` : '<div class="sign-space"></div>'}
           <p class="sign-name">${esc(ctx.signatory.fullName)}</p>
         </div>`
      : '';
  const v = ctx.verification;
  const verification = v
    ? `<div class="verify">
         <img src="${v.qrDataUri}" alt="">
         <div><strong>N° ${esc(v.number)}</strong><br>Authenticité vérifiable en scannant ce code ou sur<br>${esc(v.url)}</div>
       </div>`
    : '';
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 11pt; color: #1f2937; }
  .page { min-height: 297mm; padding: 16mm 18mm ${v ? '44mm' : '26mm'}; position: relative; }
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
  .verify { position: absolute; bottom: 20mm; left: 18mm; display: flex; gap: 10px; align-items: center; font-size: 8pt; color: #475569; line-height: 1.35; }
  .verify img { width: 22mm; height: 22mm; }
  footer { position: absolute; bottom: 10mm; left: 18mm; right: 18mm; border-top: 1px solid #cbd5e1; padding-top: 5px; font-size: 8pt; color: #64748b; text-align: center; }
  ${specimen ? SPECIMEN_CSS : ''}
  ${css}
</style></head>
<body><div class="page">
  ${specimen ? '<div class="specimen">SPÉCIMEN</div>' : ''}
  <header>
    ${ctx.logoDataUri ? `<img src="${ctx.logoDataUri}" alt="">` : ''}
    <div>
      <div class="name">${esc(i.officialName ?? i.name)}</div>
      ${address ? `<div class="sub">${esc(address)}</div>` : ''}
      ${contacts ? `<div class="sub">${esc(contacts)}</div>` : ''}
    </div>
  </header>
  <h1>${esc(title)}</h1>
  ${body}
  ${signature}
  ${verification}
  <footer>${esc(legal || i.officialName || i.name)}</footer>
</div></body></html>`;
}

/** Styles d'une carte CR80 (85,6 × 54 mm). */
function cardCss(brand: string | null): string {
  const primary = esc(brand ?? '#142B4A');
  return `
  .card, .card-back { width: 85.6mm; height: 54mm; box-sizing: border-box; overflow: hidden; position: relative;
    font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; color: #1f2937; background: #fff; }
  .card-head { display: flex; align-items: center; gap: 2mm; height: 11mm; padding: 1.5mm 3mm; background: ${primary}; color: #fff; }
  .card-head img { height: 8mm; max-width: 16mm; object-fit: contain; background: #fff; border-radius: 1mm; padding: .5mm; }
  .card-inst { font-size: 7pt; font-weight: 700; line-height: 1.1; }
  .card-kind { font-size: 6pt; text-transform: uppercase; letter-spacing: .06em; opacity: .9; }
  .card-main { display: flex; gap: 2.5mm; padding: 2.5mm 3mm; }
  .card-photo { width: 20mm; height: 25mm; flex: none; border: .3mm solid #cbd5e1; border-radius: 1mm; overflow: hidden;
    display: flex; align-items: center; justify-content: center; color: #94a3b8; font-size: 6pt; }
  .card-photo img { width: 100%; height: 100%; object-fit: cover; }
  .card-body { flex: 1; font-size: 6.5pt; line-height: 1.3; min-width: 0; padding-right: 12mm; }
  .card-body .name { font-size: 8.5pt; font-weight: 700; color: ${primary}; margin-bottom: .8mm; }
  .card-body dl { display: grid; grid-template-columns: auto 1fr; gap: .2mm 1.5mm; margin: 0; }
  .card-body dt { color: #64748b; } .card-body dd { margin: 0; font-weight: 600; }
  .card-qr { position: absolute; right: 3mm; bottom: 3mm; width: 13mm; height: 13mm; }
  .card-back { padding: 4mm; font-size: 6.5pt; line-height: 1.4; }
  .card-back .band { position: absolute; left: 0; right: 0; top: 0; height: 2mm; background: ${primary}; }
  .card-back h2 { font-size: 8pt; color: ${primary}; margin: 1mm 0 1.5mm; }
  .card-back .small { color: #64748b; font-size: 5.5pt; position: absolute; left: 4mm; right: 4mm; bottom: 3mm; }`;
}

function cardBack(ctx: DocumentContext): string {
  const i = ctx.institution;
  const v = ctx.verification;
  return `<div class="card-back"><div class="band"></div>
    <h2>${esc(i.officialName ?? i.name)}</h2>
    ${i.addressLine || i.city ? `<p>${esc([i.addressLine, i.city].filter(Boolean).join(', '))}</p>` : ''}
    ${i.phone || i.email ? `<p>${esc([i.phone, i.email].filter(Boolean).join(' · '))}</p>` : ''}
    <p>Cette carte est personnelle. Elle doit être présentée à toute demande et restituée en cas de départ de l’établissement. En cas de perte, prévenez la scolarité.</p>
    ${v ? `<div class="small">N° ${esc(v.number)} · Vérification : ${esc(v.url)}</div>` : ''}
  </div>`;
}

function cardPage(
  front: string,
  back: string,
  brand: string | null,
  css: string,
  specimen: boolean,
): string {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Carte</title>
    <style>
      @page { size: 85.6mm 54mm; margin: 0; }
      body { margin: 0; }
      .page-break { page-break-after: always; }
      ${cardCss(brand)}
      ${specimen ? SPECIMEN_CSS.replace('64pt', '20pt') : ''}
      ${css}
    </style></head>
    <body>${specimen ? '<div class="specimen">SPÉCIMEN</div>' : ''}<div class="page-break">${front}</div>${back}</body></html>`;
}

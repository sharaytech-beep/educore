import { randomInt } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DocumentTemplate as DocumentTemplateRow, Prisma } from '@educore/database';
import { toDataURL } from 'qrcode';
import { AuditService } from '../../core/audit/audit.service';
import { currentInstitutionId, currentUserId } from '../../core/common';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { PrismaService } from '../../core/database/prisma.service';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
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
import { PdfRenderer, type PageFormat } from './pdf-renderer';

/** Événement émis quand un document officiel est délivré à un étudiant (module 16 : « Document disponible »). */
export const DOCUMENT_ISSUED = 'documents.issued';
export interface DocumentIssuedPayload {
  documentId: string;
  studentId: string;
  templateKey: string;
  documentName: string;
  number: string;
}
import { renderSource } from './template-language';
import { stateHeader } from './state-header';

/** « de l’Institut… », « de l’École… » ; sinon « de l’établissement … » (article inconnu). */
function ofName(name: string): string {
  return /^[aeiouyhâàéèêîïôûAEIOUYHÂÀÉÈÊÎÏÔÛ]/.test(name)
    ? `de l’${name}`
    : `de l’établissement ${name}`;
}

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
    private readonly events: DomainEventsService,
    private readonly prisma: PrismaService,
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

  async context(
    verification: DocumentVerification | null = null,
    template?: DocumentTemplate,
  ): Promise<DocumentContext> {
    const institution = await this.settings.get();
    const logo = await this.settings.image('logo').catch(() => null);
    const backgrounds = template?.cardBackgrounds
      ? await Promise.all([
          institution.cardFrontUrl ? this.settings.image('cardFront').catch(() => null) : null,
          institution.cardBackUrl ? this.settings.image('cardBack').catch(() => null) : null,
        ])
      : [null, null];
    const signatory = (await this.signatories.list()).find((s) => s.isActive) ?? null;
    const signature = signatory?.signatureUrl
      ? await this.signatories.file(signatory.id, 'signature').catch(() => null)
      : null;
    const stamp = signatory?.stampUrl
      ? await this.signatories.file(signatory.id, 'stamp').catch(() => null)
      : null;
    return {
      institution,
      logoDataUri: dataUri(logo),
      cardFrontDataUri: dataUri(backgrounds[0]),
      cardBackDataUri: dataUri(backgrounds[1]),
      signatory: signatory
        ? {
            fullName: signatory.fullName,
            title: signatory.title,
            qualification: signatory.qualification,
            signatureDataUri: dataUri(signature),
            stampDataUri: dataUri(stamp),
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
      await this.context(null, template),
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
    const context = await this.context({ number, url, qrDataUri: await qr(url) }, template);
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
    if (request.notifyHolder && request.studentId) {
      const payload: DocumentIssuedPayload = {
        documentId: row.id,
        studentId: request.studentId,
        templateKey: template.key,
        documentName: row.title,
        number,
      };
      await this.prisma.tx((tx) => this.events.publish(tx, DOCUMENT_ISSUED, payload));
    }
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
    const context = await this.context(
      { number: 'SPÉCIMEN', url, qrDataUri: await qr(url) },
      template,
    );
    const html = this.compose(template, override, template.sample() as never, context, true);
    const buffer = await this.renderer.render(html, template.format ?? 'A4');
    return { buffer, fileName: `apercu-${key}.pdf`, mimeType: 'application/pdf' };
  }

  /**
   * Fichier d'impression d'un lot de documents « page entière » déjà émis (relevés, cartes d'une classe) : chaque
   * document garde son numéro et son QR de vérification. Rien n'est enregistré.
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
    const base = await this.context(null, template);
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
      template.format ?? 'A4',
    );
    return {
      buffer: await this.renderer.render(html, template.format ?? 'A4'),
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
      await this.context(null, template),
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
        ofName: ofName(i.officialName ?? i.name),
        acronym: i.acronym,
        city: i.city,
        address: i.addressLine,
        phone: i.phone,
        email: i.email,
        website: i.website,
        legalStatus: i.legalStatus,
        approvalRef: i.approvalRef,
        country: i.country,
        color: i.brandPrimaryColor ?? '#1E0B3D',
        accentColor: i.brandAccentColor ?? '#670CD7',
      },
      images: {
        logo: ctx.logoDataUri ?? '',
        signature: ctx.signatory?.signatureDataUri ?? '',
        stamp: ctx.signatory?.stampDataUri ?? '',
        qr: ctx.verification?.qrDataUri ?? '',
        cardFront: ctx.cardFrontDataUri ?? '',
        cardBack: ctx.cardBackDataUri ?? '',
      },
      document: {
        number: ctx.verification?.number ?? '',
        date: longDate(ctx.issuedOn, i.timezone),
        verificationUrl: ctx.verification?.url ?? '',
      },
      signatory: ctx.signatory
        ? {
            fullName: ctx.signatory.fullName,
            title: ctx.signatory.title,
            qualification: ctx.signatory.qualification ?? '',
          }
        : null,
      // En-tête officiel de l'État (drapeau, devise, tutelle), selon le pays de l'établissement.
      state: stateHeader(i.country),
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
    if (template.fullPage) {
      return fullPage(
        this.title(template, override, data, ctx),
        this.body(template, override, data, ctx),
        css,
        specimen,
        template.format ?? 'A4',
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
}

async function qr(url: string): Promise<string> {
  return toDataURL(url, { margin: 0, width: 300, errorCorrectionLevel: 'M' });
}

const SPECIMEN_CSS = `.specimen { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
  font-size: 64pt; font-weight: 700; color: rgba(220, 38, 38, .12); transform: rotate(-30deg); pointer-events: none; }`;

/**
 * Page sans en-tête : le modèle de l'établissement construit toute la page (D-53). En A6 (carte, D-99), chaque
 * `.page` fait exactement 105 × 148 mm, sans marge : recto puis verso.
 */
function fullPage(
  title: string,
  body: string,
  css: string,
  specimen: boolean,
  format: PageFormat = 'A4',
): string {
  const page =
    format === 'A6'
      ? `@page { size: 105mm 148mm; margin: 0; }
  .page { width: 105mm; height: 148mm; overflow: hidden; position: relative; page-break-after: always; }`
      : format === 'A4L'
        ? `@page { size: A4 landscape; margin: 0; }
  .page { width: 297mm; height: 210mm; overflow: hidden; padding: 10mm 12mm; position: relative; page-break-after: always; }`
        : `@page { size: A4; margin: 0; }
  .page { width: 210mm; min-height: 297mm; padding: 12mm 14mm; position: relative; page-break-after: always; }`;
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  ${page}
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 10.5pt; color: #1f2937; }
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
  const primary = i.brandPrimaryColor ?? '#1E0B3D';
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
  th { background: #f3f5f9; color: #1E0B3D; }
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

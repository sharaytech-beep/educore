import { Injectable } from '@nestjs/common';
import type {
  DocumentTemplateDetail,
  DocumentTemplateInput,
  DocumentTemplateSummary,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { currentInstitutionId, currentUserId, notFound } from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import type { DocumentTemplate } from './document-generator';
import { DocumentsAudit } from './documents.permissions';
import { DocumentsRepository } from './documents.repository';
import { DocumentsService } from './documents.service';
import { sourceErrors } from './template-language';

/** Variables communes à tous les modèles personnalisables (ajoutées par DocumentsService.variables). */
export const COMMON_VARIABLES = [
  { name: 'institution.name', label: 'Nom officiel de l’établissement' },
  { name: 'institution.acronym', label: 'Sigle' },
  { name: 'institution.city', label: 'Ville' },
  { name: 'institution.address', label: 'Adresse' },
  { name: 'institution.phone', label: 'Téléphone' },
  { name: 'institution.email', label: 'E-mail' },
  { name: 'institution.website', label: 'Site web' },
  { name: 'institution.legalStatus', label: 'Statut juridique' },
  { name: 'institution.ofName', label: 'Nom avec « de l’ » (« de l’Institut… »)' },
  { name: 'institution.approvalRef', label: 'Référence d’agrément / d’habilitation' },
  { name: 'institution.color', label: 'Couleur principale' },
  { name: 'institution.accentColor', label: 'Couleur d’accent' },
  { name: 'images.logo', label: 'Logo (dans src="…" d’une image)' },
  { name: 'images.signature', label: 'Signature du signataire (image)' },
  { name: 'images.stamp', label: 'Cachet de l’établissement (image)' },
  { name: 'state.flag', label: 'Drapeau du pays (dans src="…" d’une image)' },
  { name: 'state.name', label: 'Nom de l’État (« République du Sénégal »)' },
  { name: 'state.motto', label: 'Devise nationale' },
  { name: 'state.ministry', label: 'Ministère de tutelle' },
  { name: 'state.direction', label: 'Direction de tutelle' },
  { name: 'images.qr', label: 'QR de vérification (image)' },
  { name: 'document.number', label: 'Numéro du document' },
  { name: 'document.date', label: 'Date d’émission (en lettres)' },
  { name: 'document.verificationUrl', label: 'Lien de vérification' },
  { name: 'signatory.fullName', label: 'Nom du signataire' },
  { name: 'signatory.title', label: 'Fonction du signataire' },
  { name: 'signatory.qualification', label: 'Qualité du signataire' },
];

/**
 * Personnalisation des modèles par l'établissement (D-30) : le texte par défaut reste dans le code ; une
 * personnalisation le remplace (une ligne par modèle, versionnée) et peut être retirée pour revenir au défaut.
 */
@Injectable()
export class DocumentTemplatesService {
  constructor(
    private readonly documents: DocumentsService,
    private readonly repository: DocumentsRepository,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<DocumentTemplateSummary[]> {
    const rows = new Map((await this.repository.listTemplates()).map((r) => [r.key, r]));
    return this.documents
      .customizable()
      .map((t) => {
        const row = rows.get(t.key);
        return {
          key: t.key,
          label: t.label ?? t.key,
          format: t.format ?? 'A4',
          customized: !!row,
          version: row?.version ?? null,
          updatedAt: row?.updatedAt.toISOString() ?? null,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }

  private template(key: string): DocumentTemplate {
    const template = this.documents.template(key);
    if (!template?.source) throw notFound('Modèle introuvable.');
    return template;
  }

  async get(key: string): Promise<DocumentTemplateDetail> {
    const template = this.template(key);
    const row = await this.repository.findTemplate(key);
    const source = template.source!;
    return {
      key,
      label: template.label ?? key,
      format: template.format ?? 'A4',
      customized: !!row,
      version: row?.version ?? null,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      defaultTitle: source.title,
      defaultBody: source.body,
      title: row?.title ?? source.title,
      body: row?.body ?? source.body,
      css: row?.css ?? source.css ?? null,
      variables: [...(template.variables ?? []), ...COMMON_VARIABLES],
    };
  }

  /** Variables autorisées : celles du modèle, les variables communes et leurs objets parents (pour {{#if}}). */
  private known(template: DocumentTemplate): string[] {
    const names = [...(template.variables ?? []), ...COMMON_VARIABLES].map((v) => v.name);
    const parents = names.flatMap((n) =>
      n
        .split('.')
        .slice(0, -1)
        .map((_, i, parts) => parts.slice(0, i + 1).join('.')),
    );
    return [...new Set([...names, ...parents])];
  }

  validate(key: string, input: DocumentTemplateInput): void {
    const template = this.template(key);
    const known = this.known(template);
    const details: { path: string; message: string }[] = [];
    const title = sourceErrors(input.title, known);
    const body = sourceErrors(input.body, known);
    if (title.length) details.push({ path: 'title', message: title.join(' ') });
    if (body.length) details.push({ path: 'body', message: body.join(' ') });
    if (input.css && /<\/?style|@import|url\s*\(/i.test(input.css)) {
      details.push({
        path: 'css',
        message: 'Le CSS ne peut ni importer de fichier ni charger d’image externe.',
      });
    }
    if (details.length > 0) {
      throw new ApiException(400, 'TEMPLATE_INVALID', 'Le modèle contient des erreurs.', details);
    }
  }

  async save(key: string, input: DocumentTemplateInput): Promise<DocumentTemplateDetail> {
    this.validate(key, input);
    const before = await this.repository.findTemplate(key);
    const row = await this.repository.upsertTemplate(
      currentInstitutionId(),
      key,
      { title: input.title, body: input.body, css: input.css ?? null },
      currentUserId(),
    );
    await this.audit.log({
      action: DocumentsAudit.templateUpdated,
      entity: 'template',
      entityId: row.id,
      before: before ? { key, version: before.version, title: before.title } : null,
      after: { key, version: row.version, title: row.title },
    });
    return this.get(key);
  }

  async reset(key: string): Promise<DocumentTemplateDetail> {
    this.template(key);
    const row = await this.repository.findTemplate(key);
    if (row) {
      await this.repository.deleteTemplate(row.id);
      await this.audit.log({
        action: DocumentsAudit.templateReset,
        entity: 'template',
        entityId: row.id,
        before: { key, version: row.version, title: row.title, body: row.body },
      });
    }
    return this.get(key);
  }

  preview(key: string, input?: DocumentTemplateInput) {
    if (input) this.validate(key, input);
    return this.documents.preview(key, input);
  }
}

import { HttpStatus, Injectable } from '@nestjs/common';
import type { User } from '@educore/database';
import {
  SUBMIT_REQUIRED_FIELDS,
  WITHDRAWABLE,
  type ApplicantApplicationDto,
  type ApplicantRegisterInput,
  type ApplicationDraftInput,
  type DocumentFormat,
  type PublicAdmissionsDto,
  type QuickApplicationInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { AuthService } from '../../core/auth/auth.service';
import { PermissionService } from '../../core/auth/permission.service';
import {
  conflict,
  currentInstitutionId,
  fromIsoDate,
  notFound,
  toIsoDate,
} from '../../core/common';
import { withTenant } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';
import { NumberingService } from '../institution/numbering.service';
import { AdmissionsAudit } from './admissions.events';
import { LETTER_TEMPLATES } from './admissions.letters';
import { toApplicationDto } from './admissions.mapper';
import { AdmissionsNotifier } from './admissions.notifier';
import { AdmissionsRepository, type ApplicationRow } from './admissions.repository';
import { ApplicationsService } from './applications.service';
import {
  CampaignsService,
  isCampaignOpen,
  todayIso,
  toRequiredDocumentDto,
} from './campaigns.service';

type Applicant = Pick<User, 'id' | 'email' | 'firstName' | 'lastName' | 'emailVerifiedAt'>;

const notEditable = () =>
  conflict(
    'APPLICATION_LOCKED',
    'Ce dossier ne peut plus être modifié : il est en cours de traitement par l’établissement.',
  );

/**
 * Parcours du candidat (pages publiques /candidater/:slug) : création de compte, dossier en plusieurs étapes, pièces
 * justificatives, dépôt, suivi et retrait. L'établissement est déterminé par l'adresse (slug) ; le candidat n'est
 * pas membre de l'établissement (D-25) et n'accède qu'à ses propres dossiers : un autre dossier répond 404.
 */
@Injectable()
export class ApplicantService {
  constructor(
    private readonly repository: AdmissionsRepository,
    private readonly campaigns: CampaignsService,
    private readonly applications: ApplicationsService,
    private readonly numbering: NumberingService,
    private readonly storage: StorageService,
    private readonly documents: DocumentsService,
    private readonly auth: AuthService,
    private readonly permissions: PermissionService,
    private readonly notifier: AdmissionsNotifier,
    private readonly audit: AuditService,
  ) {}

  /** Exécute `fn` dans l'établissement désigné par `slug`, s'il existe, est actif et a le module Admissions. */
  async within<T>(slug: string, fn: () => Promise<T>): Promise<T> {
    const institution = await this.repository.institutionBySlug(slug);
    if (!institution) throw notFound('Établissement introuvable.');
    return withTenant(institution.id, async () => {
      const disabled = await this.permissions.disabledModules(institution.id);
      if (disabled.has('admissions'))
        throw notFound('Les candidatures en ligne ne sont pas ouvertes.');
      return fn();
    });
  }

  // ─── Public ──────────────────────────────────────────────────────────────────

  publicInfo(slug: string): Promise<PublicAdmissionsDto> {
    return this.within(slug, async () => {
      const institution = (await this.repository.institutionBySlug(slug))!;
      const today = todayIso();
      const campuses = await this.repository.activeCampuses();
      const [rows] = await this.repository.listCampaigns(
        {
          status: 'published',
          opensOn: { lte: fromIsoDate(today) },
          OR: [{ closesOn: null }, { closesOn: { gte: fromIsoDate(today) } }],
        },
        [{ closesOn: { sort: 'asc', nulls: 'last' } }],
      );
      return {
        institution: {
          name: institution.name,
          slug: institution.slug,
          city: institution.city,
          logoUrl: institution.logoFileId ? `/api/v1/public/admissions/${slug}/logo` : null,
        },
        campaigns: rows.map((c) => ({
          id: c.id,
          title: c.title,
          description: c.description,
          conditions: c.conditions,
          opensOn: toIsoDate(c.opensOn),
          closesOn: c.closesOn ? toIsoDate(c.closesOn) : null,
          applicationFee: c.applicationFee.toString(),
          academicYearName: c.academicYear.name,
          programs: c.programs.map((p) => ({
            id: p.programId,
            name: p.program.name,
            levelName: p.level?.name ?? null,
          })),
        })),
        campuses,
      };
    });
  }

  logo(slug: string): Promise<StoredFileContent> {
    return this.within(slug, async () => {
      const institution = (await this.repository.institutionBySlug(slug))!;
      const file = await this.storage.read(institution.logoFileId);
      if (!file) throw notFound('Logo introuvable.');
      return file;
    });
  }

  /**
   * Création d'un compte candidat. Réponse identique que l'adresse soit nouvelle ou non (on ne révèle pas quelles
   * adresses ont un compte) ; le champ piège rempli par les robots est ignoré silencieusement.
   */
  register(slug: string, input: ApplicantRegisterInput): Promise<{ message: string }> {
    return this.within(slug, async () => {
      const message =
        'Si cette adresse n’avait pas encore de compte, il vient d’être créé : un e-mail de confirmation vous a été envoyé. Connectez-vous pour commencer votre dossier.';
      if (input.website) return { message };
      await this.auth.registerAccount(input);
      return { message };
    });
  }

  /**
   * Demande d'admission rapide depuis le site : compte candidat créé (ou retrouvé) avec l'e-mail, dossier rempli et
   * déposé aussitôt, numéro attribué. Pièces obligatoires manquantes : dossier « à compléter », que le candidat
   * complète depuis son espace. Réponse identique que l'adresse soit connue ou non.
   */
  quickApply(slug: string, input: QuickApplicationInput): Promise<{ message: string }> {
    const message =
      'Votre demande d’admission est enregistrée. Un e-mail vient de vous être envoyé pour accéder à votre espace candidat et y ajouter vos pièces justificatives.';
    if (input.website) return Promise.resolve({ message });
    return this.within(slug, async () => {
      const campaign = await this.campaigns.campaign(input.campaignId);
      if (!isCampaignOpen(campaign)) {
        throw conflict('CAMPAIGN_CLOSED', 'Cette campagne ne reçoit pas de candidatures.');
      }
      const entry = campaign.programs.find((p) => p.programId === input.programId);
      if (!entry) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Cette filière n’est pas ouverte aux candidatures.',
          [{ path: 'programId', message: 'Filière non proposée.' }],
        );
      }
      const campuses = await this.repository.activeCampuses();
      if (input.campusId ? !campuses.some((c) => c.id === input.campusId) : campuses.length > 1) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Choisissez votre campus.',
          [{ path: 'campusId', message: 'Campus obligatoire.' }],
        );
      }

      const { user, setupUrl } = await this.auth.provisionApplicant(input, `/candidater/${slug}`);
      if (await this.repository.activeApplication(campaign.id, user.id)) {
        throw conflict(
          'APPLICATION_EXISTS',
          'Une demande est déjà en cours avec cette adresse e-mail : connectez-vous à votre espace candidat pour la suivre.',
        );
      }
      const required = await this.repository.listRequiredDocuments([input.programId]);
      const missing = required.filter((r) => r.isRequired);
      const fee = campaign.applicationFee;
      const status = missing.length > 0 ? 'incomplete' : fee > 0n ? 'pending_payment' : 'submitted';
      const reason =
        missing.length > 0
          ? `Ajoutez vos pièces justificatives : ${missing.map((r) => r.label).join(', ')}.`
          : null;

      const id = await this.repository.tx(async (tx) => {
        const row = await this.repository.createApplicationIn(tx, {
          institutionId: currentInstitutionId(),
          campaignId: campaign.id,
          applicantUserId: user.id,
          programId: entry.programId,
          levelId: entry.levelId,
          campusId: input.campusId ?? campuses[0]?.id ?? null,
          consentedAt: new Date(),
          firstName: input.firstName,
          lastName: input.lastName,
          birthDate: fromIsoDate(input.birthDate),
          birthPlace: input.birthPlace,
          sex: input.sex,
          nationality: input.nationality,
          phone: input.phone,
          email: input.email.trim().toLowerCase(),
          lastDiploma: input.lastDiploma,
          feeAmount: fee,
          updatedById: user.id,
        });
        const number = await this.numbering.next('application', {
          client: tx,
          academicYearId: campaign.academicYearId,
        });
        const ok = await this.repository.transition(tx, {
          institutionId: row.institutionId,
          applicationId: row.id,
          from: 'draft',
          to: status,
          reason,
          visibleToApplicant: true,
          actorUserId: user.id,
          data: { number, submittedAt: new Date() },
        });
        if (!ok) throw notEditable();
        await this.audit.log(
          {
            action: AdmissionsAudit.applicationSubmitted,
            entity: 'application',
            entityId: row.id,
            actorUserId: user.id,
            after: { status, via: 'site_form', newAccount: !!setupUrl },
          },
          tx,
        );
        return row.id;
      });
      const fresh = await this.own(user, id);
      await this.notifier.quickReceived(fresh, setupUrl);
      return { message };
    });
  }

  // ─── Dossiers du candidat ────────────────────────────────────────────────────

  myApplications(slug: string, user: Applicant): Promise<ApplicantApplicationDto[]> {
    return this.within(slug, async () => {
      const rows = await this.repository.applicantApplications(user.id);
      return Promise.all(rows.map((r) => this.dto(r)));
    });
  }

  get(slug: string, user: Applicant, id: string): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => this.dto(await this.own(user, id)));
  }

  /** Commence un dossier (ou reprend celui en cours pour cette campagne). */
  start(slug: string, user: Applicant, campaignId: string): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => {
      const campaign = await this.campaigns.campaign(campaignId);
      if (!isCampaignOpen(campaign)) {
        throw conflict('CAMPAIGN_CLOSED', 'Cette campagne ne reçoit pas de candidatures.');
      }
      const existing = await this.repository.activeApplication(campaignId, user.id);
      if (existing) return this.dto(await this.own(user, existing.id));
      const only = campaign.programs.length === 1 ? campaign.programs[0]! : null;
      try {
        const row = await this.repository.createApplication({
          institutionId: currentInstitutionId(),
          campaignId,
          applicantUserId: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          programId: only?.programId ?? null,
          levelId: only?.levelId ?? null,
          feeAmount: campaign.applicationFee,
        });
        return this.dto(await this.own(user, row.id));
      } catch (error) {
        if (String(error).includes('applications_one_active_per_campaign')) {
          const again = await this.repository.activeApplication(campaignId, user.id);
          if (again) return this.dto(await this.own(user, again.id));
        }
        throw error;
      }
    });
  }

  updateDraft(
    slug: string,
    user: Applicant,
    id: string,
    input: ApplicationDraftInput,
  ): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => {
      const row = await this.editable(user, id);
      let levelId: string | null | undefined;
      if (input.programId !== undefined && input.programId !== row.programId) {
        if (input.programId) {
          const campaign = await this.campaigns.campaign(row.campaignId);
          const entry = campaign.programs.find((p) => p.programId === input.programId);
          if (!entry) {
            throw new ApiException(
              HttpStatus.BAD_REQUEST,
              'VALIDATION_ERROR',
              'Cette formation n’est pas ouverte dans cette campagne.',
              [{ path: 'programId', message: 'Formation non proposée dans cette campagne.' }],
            );
          }
          levelId = entry.levelId;
        } else {
          levelId = null;
        }
      }
      if (
        row.status === 'incomplete' &&
        input.programId !== undefined &&
        input.programId !== row.programId
      ) {
        throw conflict(
          'PROGRAM_LOCKED',
          'La formation ne peut plus être changée une fois le dossier déposé.',
        );
      }
      if (input.campusId) {
        const campuses = await this.repository.activeCampuses();
        if (!campuses.some((c) => c.id === input.campusId)) {
          throw new ApiException(
            HttpStatus.BAD_REQUEST,
            'VALIDATION_ERROR',
            'Ce campus n’accueille pas de candidats.',
            [{ path: 'campusId', message: 'Campus inconnu.' }],
          );
        }
      }
      const { consent, ...fields } = input;
      await this.repository.updateApplication(id, {
        ...fields,
        // Consentement : horodaté à l'acceptation, effacé si le candidat décoche la case.
        ...(consent !== undefined
          ? { consentedAt: consent ? (row.consentedAt ?? new Date()) : null }
          : {}),
        ...(input.birthDate !== undefined
          ? { birthDate: input.birthDate ? fromIsoDate(input.birthDate) : null }
          : {}),
        ...(levelId !== undefined ? { levelId } : {}),
        updatedById: user.id,
      });
      return this.dto(await this.own(user, id));
    });
  }

  uploadDocument(
    slug: string,
    user: Applicant,
    id: string,
    requiredDocumentId: string,
    upload: UploadedImage | undefined,
  ): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => {
      const row = await this.editable(user, id);
      const required = await this.repository.findRequiredDocument(requiredDocumentId);
      if (!required || (required.programId && required.programId !== row.programId)) {
        throw notFound('Pièce introuvable pour cette formation.');
      }
      await this.repository.tx(async (tx) => {
        const file = await this.storage.saveDocument(upload, {
          purpose: 'application_document',
          formats: required.acceptedFormats as DocumentFormat[],
          maxBytes: required.maxSizeMb * 1024 * 1024,
          client: tx,
        });
        await this.repository.retireDocuments(tx, id, required.id);
        await this.repository.createDocument(tx, {
          institutionId: row.institutionId,
          applicationId: id,
          requiredDocumentId: required.id,
          label: required.label,
          fileId: file.id,
        });
      });
      return this.dto(await this.own(user, id));
    });
  }

  removeDocument(
    slug: string,
    user: Applicant,
    id: string,
    documentId: string,
  ): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => {
      await this.editable(user, id);
      const doc = await this.repository.findDocument(id, documentId);
      if (!doc) throw notFound('Pièce introuvable.');
      if (doc.status === 'accepted') {
        throw conflict('DOCUMENT_ACCEPTED', 'Cette pièce a déjà été validée par l’établissement.');
      }
      await this.repository.removeDocument(documentId);
      return this.dto(await this.own(user, id));
    });
  }

  documentFile(
    slug: string,
    user: Applicant,
    id: string,
    documentId: string,
  ): Promise<StoredFileContent> {
    return this.within(slug, async () => {
      await this.own(user, id);
      const doc = await this.repository.findDocument(id, documentId);
      const file = doc ? await this.storage.read(doc.fileId) : null;
      if (!file) throw notFound('Pièce introuvable.');
      return file;
    });
  }

  /**
   * Dépôt du dossier. Brouillon : campagne ouverte, e-mail confirmé, champs et pièces obligatoires ; le dossier
   * reçoit son numéro et attend le paiement des frais s'il y en a. Dossier incomplet : retour à l'étude.
   */
  submit(slug: string, user: Applicant, id: string): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => {
      const row = await this.editable(user, id);
      if (!user.emailVerifiedAt) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'EMAIL_NOT_VERIFIED',
          'Confirmez votre adresse e-mail (lien reçu par e-mail) avant de déposer votre dossier.',
        );
      }
      const missing = SUBMIT_REQUIRED_FIELDS.filter(([field]) => {
        const value = row[field as keyof ApplicationRow];
        return value === null || value === undefined || value === '';
      });
      if (missing.length > 0) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'MISSING_FIELDS',
          `Complétez votre dossier : ${missing.map(([, label]) => label).join(', ')}.`,
          missing.map(([field, label]) => ({ path: field, message: `${label} : obligatoire.` })),
        );
      }
      if (!row.consentedAt) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'CONSENT_REQUIRED',
          'Acceptez la politique de confidentialité et les conditions générales pour déposer votre dossier.',
          [{ path: 'consent', message: 'Consentement obligatoire.' }],
        );
      }
      if (!row.campusId && (await this.repository.activeCampuses()).length > 1) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'MISSING_FIELDS',
          'Complétez votre dossier : Campus.',
          [{ path: 'campusId', message: 'Campus : obligatoire.' }],
        );
      }
      const required = await this.repository.listRequiredDocuments([row.programId]);
      const absent = required.filter(
        (r) =>
          r.isRequired &&
          !row.documents.some((d) => d.requiredDocumentId === r.id && d.status !== 'rejected'),
      );
      if (absent.length > 0) {
        throw conflict(
          'MISSING_DOCUMENTS',
          `Pièces à fournir : ${absent.map((r) => r.label).join(', ')}.`,
          absent.map((r) => ({ id: r.id, label: r.label })),
        );
      }
      const campaign = await this.campaigns.campaign(row.campaignId);
      if (!campaign.programs.some((p) => p.programId === row.programId)) {
        throw conflict(
          'PROGRAM_NOT_OFFERED',
          'Cette formation n’est plus proposée dans la campagne.',
        );
      }

      let status: 'submitted' | 'pending_payment' | 'under_review';
      await this.repository.tx(async (tx) => {
        if (row.status === 'draft') {
          const number =
            row.number ??
            (await this.numbering.next('application', {
              client: tx,
              academicYearId: campaign.academicYearId,
            }));
          const fee = campaign.applicationFee;
          status = fee > 0n ? 'pending_payment' : 'submitted';
          const ok = await this.repository.transition(tx, {
            institutionId: row.institutionId,
            applicationId: id,
            from: 'draft',
            to: status,
            reason: null,
            visibleToApplicant: true,
            actorUserId: user.id,
            data: { number, submittedAt: new Date(), feeAmount: fee },
          });
          if (!ok) throw notEditable();
        } else {
          status = 'under_review';
          const ok = await this.repository.transition(tx, {
            institutionId: row.institutionId,
            applicationId: id,
            from: 'incomplete',
            to: 'under_review',
            reason: 'Dossier complété par le candidat.',
            visibleToApplicant: true,
            actorUserId: user.id,
          });
          if (!ok) throw notEditable();
        }
        await this.audit.log(
          {
            action: AdmissionsAudit.applicationSubmitted,
            entity: 'application',
            entityId: id,
            after: { status, from: row.status },
          },
          tx,
        );
      });
      const fresh = await this.own(user, id);
      await this.notifier.statusChanged(fresh, fresh.status, null);
      return this.dto(fresh);
    });
  }

  withdraw(
    slug: string,
    user: Applicant,
    id: string,
    reason: string | null,
  ): Promise<ApplicantApplicationDto> {
    return this.within(slug, async () => {
      const row = await this.own(user, id);
      if (!WITHDRAWABLE.includes(row.status) || row.convertedAt) {
        throw conflict('NOT_WITHDRAWABLE', 'Ce dossier ne peut plus être retiré.');
      }
      await this.repository.tx(async (tx) => {
        const ok = await this.repository.transition(tx, {
          institutionId: row.institutionId,
          applicationId: id,
          from: row.status,
          to: 'cancelled',
          reason: reason ?? 'Retiré par le candidat.',
          visibleToApplicant: true,
          actorUserId: user.id,
        });
        if (!ok) throw notEditable();
        await this.repository.supersedePendingDecisions(tx, id);
        await this.audit.log(
          {
            action: AdmissionsAudit.applicationWithdrawn,
            entity: 'application',
            entityId: id,
            before: { status: row.status },
            after: { reason },
          },
          tx,
        );
      });
      return this.dto(await this.own(user, id));
    });
  }

  acknowledgement(slug: string, user: Applicant, id: string): Promise<GeneratedDocument> {
    return this.within(slug, async () => {
      const row = await this.own(user, id);
      if (!row.submittedAt) {
        throw conflict('LETTER_NOT_AVAILABLE', 'Votre dossier n’a pas encore été déposé.');
      }
      const campaign = await this.campaigns.campaign(row.campaignId);
      return this.documents.generate({
        template: LETTER_TEMPLATES.acknowledgement,
        data: this.applications.letterData(row, campaign.academicYear.name),
        fileName: `accuse-reception-${row.number ?? row.id}.pdf`,
      });
    });
  }

  // ─── Outils ──────────────────────────────────────────────────────────────────

  private async own(user: Applicant, id: string): Promise<ApplicationRow> {
    const row = await this.repository.findApplication(id);
    if (!row || row.applicantUserId !== user.id) throw notFound('Dossier introuvable.');
    return row;
  }

  private async editable(user: Applicant, id: string): Promise<ApplicationRow> {
    const row = await this.own(user, id);
    if (row.status === 'draft') {
      if (!isCampaignOpen(row.campaign)) {
        throw conflict(
          'CAMPAIGN_CLOSED',
          'La campagne est close : le dossier ne peut plus être déposé.',
        );
      }
      return row;
    }
    if (row.status === 'incomplete') return row;
    throw notEditable();
  }

  private async dto(row: ApplicationRow): Promise<ApplicantApplicationDto> {
    const [files, required] = await Promise.all([
      this.applications.files(row),
      this.repository.listRequiredDocuments([row.programId]),
    ]);
    return toApplicationDto(row, {
      files,
      requiredDocuments: required.map(toRequiredDocumentDto),
      internal: false,
    });
  }
}

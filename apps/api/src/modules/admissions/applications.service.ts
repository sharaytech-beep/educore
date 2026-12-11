import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import {
  APPLICATION_STATUS_LABELS,
  DECIDABLE_STATUSES,
  MANUAL_TRANSITIONS,
  type AdmissionAcceptedPayload,
  type AdmissionLetter,
  type ApplicationDetail,
  type ApplicationListItem,
  type ApplicationListQuery,
  type ApplicationStatus,
  type AssignReviewersInput,
  type ChangeStatusInput,
  type ConfirmFeeInput,
  type LetterInput,
  type PaginatedResult,
  type ProposeDecisionInput,
  type ReviewDocumentInput,
  type ReviewerOption,
  type ReviewInput,
  type ValidateDecisionInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { StorageService, type StoredFileContent } from '../../core/storage/storage.service';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';
import { AdmissionsAudit, AdmissionsEvents } from './admissions.events';
import { LETTER_TEMPLATES, type AdmittedListData, type LetterData } from './admissions.letters';
import { namesMap, toApplicationDto, type FileInfo } from './admissions.mapper';
import { AdmissionsNotifier } from './admissions.notifier';
import { AdmissionsPermissions as P } from './admissions.permissions';
import {
  AdmissionsRepository,
  type ApplicationListRow,
  type ApplicationRow,
} from './admissions.repository';
import { CampaignsService, parseCriteria, toRequiredDocumentDto } from './campaigns.service';

const LIST_SORT = ['lastName', 'firstName', 'number', 'submittedAt', 'status', 'createdAt'];

const staleStatus = () =>
  conflict(
    'APPLICATION_CHANGED',
    'Ce dossier vient d’être modifié par quelqu’un d’autre : rechargez-le puis recommencez.',
  );

/** Instruction des candidatures par l'établissement (PRD §2.3, prompt 06). */
@Injectable()
export class ApplicationsService {
  constructor(
    private readonly repository: AdmissionsRepository,
    private readonly campaigns: CampaignsService,
    private readonly storage: StorageService,
    private readonly documents: DocumentsService,
    private readonly events: DomainEventsService,
    private readonly notifier: AdmissionsNotifier,
    private readonly audit: AuditService,
  ) {}

  // ─── Lecture ─────────────────────────────────────────────────────────────────

  private listWhere(query: ApplicationListQuery): Prisma.ApplicationWhereInput {
    const q = query.q?.trim();
    return {
      // Un brouillon appartient encore au candidat : l'établissement ne le voit que s'il le demande.
      status: query.status ?? { not: 'draft' },
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.mine ? { reviews: { some: { reviewerUserId: currentUserId() ?? '' } } } : {}),
      ...(q
        ? {
            OR: [
              { lastName: { contains: q, mode: 'insensitive' } },
              { firstName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { number: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async list(query: ApplicationListQuery): Promise<PaginatedResult<ApplicationListItem>> {
    const [rows, total] = await this.repository.listApplications(
      this.listWhere(query),
      orderByFrom(query.sort, LIST_SORT, [{ submittedAt: 'desc' }, { createdAt: 'desc' }]),
      skipTake(query),
    );
    return paginated(rows.map(toListItem), total, query);
  }

  async get(id: string): Promise<ApplicationDetail> {
    const row = await this.application(id);
    const canReview = currentContext().permissions?.has(P.review) ?? false;
    const [files, requiredDocuments, reviews, decisions] = await Promise.all([
      this.files(row),
      this.repository.listRequiredDocuments([row.programId]),
      canReview ? this.repository.reviews(id) : Promise.resolve(null),
      this.repository.decisions(id),
    ]);
    const names = namesMap(
      await this.repository.userNames([
        ...row.history.map((h) => h.actorUserId),
        ...(reviews ?? []).map((r) => r.reviewerUserId),
        ...decisions.flatMap((d) => [d.proposedById, d.validatedById]),
      ]),
    );
    const base = toApplicationDto(row, {
      files,
      requiredDocuments: requiredDocuments.map(toRequiredDocumentDto),
      internal: true,
      names,
    });
    return {
      ...base,
      campaignCriteria: parseCriteria(row.campaign.criteria),
      feeReference: row.feeReference,
      feePaidAt: row.feePaidAt?.toISOString() ?? null,
      convertedAt: row.convertedAt?.toISOString() ?? null,
      studentId: row.studentId,
      reviews:
        reviews?.map((r) => ({
          id: r.id,
          reviewerUserId: r.reviewerUserId,
          reviewerName: names.get(r.reviewerUserId) ?? '—',
          scores: (r.scores ?? {}) as Record<string, number>,
          total: r.total ? Number(r.total) : null,
          recommendation: r.recommendation,
          comment: r.comment,
          submittedAt: r.submittedAt?.toISOString() ?? null,
        })) ?? null,
      decisions: decisions.map((d) => ({
        id: d.id,
        decision: d.decision,
        reason: d.reason,
        proposedByName: d.proposedById ? (names.get(d.proposedById) ?? null) : null,
        proposedAt: d.proposedAt.toISOString(),
        validatedByName: d.validatedById ? (names.get(d.validatedById) ?? null) : null,
        validatedAt: d.validatedAt?.toISOString() ?? null,
        superseded: !!d.supersededAt,
      })),
      allowedTransitions: [...MANUAL_TRANSITIONS[row.status]],
    };
  }

  async application(id: string): Promise<ApplicationRow> {
    const row = await this.repository.findApplication(id);
    // Un brouillon n'est pas encore transmis à l'établissement.
    if (!row || row.status === 'draft') throw notFound('Candidature introuvable.');
    return row;
  }

  async files(row: ApplicationRow): Promise<Map<string, FileInfo>> {
    const infos = await this.repository.fileInfos(row.documents.map((d) => d.fileId));
    return new Map(infos.map((f) => [f.id, f]));
  }

  async documentFile(applicationId: string, documentId: string): Promise<StoredFileContent> {
    await this.application(applicationId);
    const doc = await this.repository.findDocument(applicationId, documentId);
    const file = doc ? await this.storage.read(doc.fileId) : null;
    if (!file) throw notFound('Pièce introuvable.');
    return file;
  }

  async reviewerOptions(): Promise<ReviewerOption[]> {
    const users = await this.repository.usersWithPermission(P.review);
    return users
      .map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}` }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  // ─── Statut ──────────────────────────────────────────────────────────────────

  /** Changement manuel de statut, selon la machine à états (MANUAL_TRANSITIONS), avec historique. */
  async changeStatus(id: string, input: ChangeStatusInput): Promise<ApplicationDetail> {
    const row = await this.application(id);
    if (!MANUAL_TRANSITIONS[row.status].includes(input.status)) {
      throw conflict(
        'INVALID_TRANSITION',
        `Un dossier « ${APPLICATION_STATUS_LABELS[row.status]} » ne peut pas passer à « ${APPLICATION_STATUS_LABELS[input.status]} ».`,
        { allowed: MANUAL_TRANSITIONS[row.status] },
      );
    }
    if (input.status === 'incomplete' && !input.reason) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Indiquez au candidat ce qui manque à son dossier.',
        [{ path: 'reason', message: 'Indiquez au candidat ce qui manque à son dossier.' }],
      );
    }
    if (row.convertedAt) {
      throw conflict(
        'APPLICATION_CONVERTED',
        'Ce candidat est déjà inscrit : le dossier est clos.',
      );
    }
    const visible = input.status === 'incomplete' ? true : input.visibleToApplicant;
    await this.repository.tx(async (tx) => {
      const ok = await this.repository.transition(tx, {
        institutionId: currentInstitutionId(),
        applicationId: id,
        from: row.status,
        to: input.status,
        reason: input.reason ?? null,
        visibleToApplicant: visible,
        actorUserId: currentUserId(),
      });
      if (!ok) throw staleStatus();
      if (input.status === 'cancelled') {
        // Un dossier annulé n'a plus de décision en attente.
        await this.repository.supersedePendingDecisions(tx, id);
      }
      await this.audit.log(
        {
          action: AdmissionsAudit.applicationStatusChanged,
          entity: 'application',
          entityId: id,
          before: { status: row.status },
          after: { status: input.status, reason: input.reason },
        },
        tx,
      );
    });
    await this.notifier.statusChanged(row, input.status, visible ? (input.reason ?? null) : null);
    return this.get(id);
  }

  async reviewDocument(
    applicationId: string,
    documentId: string,
    input: ReviewDocumentInput,
  ): Promise<ApplicationDetail> {
    await this.application(applicationId);
    const doc = await this.repository.findDocument(applicationId, documentId);
    if (!doc) throw notFound('Pièce introuvable.');
    await this.repository.reviewDocument(documentId, {
      status: input.status,
      comment: input.comment ?? null,
      reviewedById: currentUserId(),
    });
    await this.audit.log({
      action: AdmissionsAudit.documentReviewed,
      entity: 'application_document',
      entityId: documentId,
      before: { status: doc.status },
      after: input,
    });
    return this.get(applicationId);
  }

  /** Paiement des frais constaté par la caisse : le dossier passe de « en attente de paiement » à « soumis ». */
  async confirmFee(id: string, input: ConfirmFeeInput): Promise<ApplicationDetail> {
    const row = await this.application(id);
    if (row.status !== 'pending_payment') {
      throw conflict('FEE_NOT_EXPECTED', 'Ce dossier n’attend pas de paiement.');
    }
    await this.repository.tx(async (tx) => {
      const ok = await this.repository.transition(tx, {
        institutionId: currentInstitutionId(),
        applicationId: id,
        from: 'pending_payment',
        to: 'submitted',
        reason: 'Frais de candidature reçus.',
        visibleToApplicant: true,
        actorUserId: currentUserId(),
        data: {
          feePaidAt: new Date(),
          feeReference: input.reference,
          feeConfirmedById: currentUserId(),
        },
      });
      if (!ok) throw staleStatus();
      await this.audit.log(
        {
          action: AdmissionsAudit.feeConfirmed,
          entity: 'application',
          entityId: id,
          after: { amount: row.feeAmount.toString(), reference: input.reference },
        },
        tx,
      );
    });
    await this.notifier.statusChanged(row, 'submitted', 'Frais de candidature reçus.');
    return this.get(id);
  }

  // ─── Évaluation par la commission ────────────────────────────────────────────

  async assignReviewers(id: string, input: AssignReviewersInput): Promise<ApplicationDetail> {
    await this.application(id);
    const allowed = new Set((await this.reviewerOptions()).map((o) => o.id));
    const unknown = input.userIds.filter((u) => !allowed.has(u));
    if (unknown.length > 0) {
      throw conflict(
        'NOT_A_REVIEWER',
        'Une des personnes choisies n’a pas le droit d’évaluer les dossiers.',
        { userIds: unknown },
      );
    }
    const added = await this.repository.assignReviewers(
      currentInstitutionId(),
      id,
      [...new Set(input.userIds)],
      currentUserId(),
    );
    await this.audit.log({
      action: AdmissionsAudit.reviewersAssigned,
      entity: 'application',
      entityId: id,
      after: { userIds: input.userIds, added },
    });
    return this.get(id);
  }

  /** Évaluation de l'utilisateur courant : brouillon modifiable, puis rendue (verrouillée). */
  async saveMyReview(id: string, input: ReviewInput): Promise<ApplicationDetail> {
    const row = await this.application(id);
    const userId = currentUserId()!;
    const review = await this.repository.findReview(id, userId);
    if (!review) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'REVIEW_NOT_ASSIGNED',
        'Ce dossier ne vous a pas été confié pour évaluation.',
      );
    }
    if (review.submittedAt) {
      throw conflict('REVIEW_SUBMITTED', 'Votre évaluation a déjà été rendue.');
    }
    const criteria = parseCriteria(row.campaign.criteria);
    const errors: { path: string; message: string }[] = [];
    for (const [key, value] of Object.entries(input.scores)) {
      const criterion = criteria.find((c) => c.key === key);
      if (!criterion) errors.push({ path: `scores.${key}`, message: 'Critère inconnu.' });
      else if (value > criterion.max)
        errors.push({ path: `scores.${key}`, message: `${criterion.max} au plus.` });
    }
    if (input.submit) {
      for (const c of criteria) {
        if (input.scores[c.key] === undefined)
          errors.push({ path: `scores.${c.key}`, message: 'Note manquante.' });
      }
      if (!input.recommendation)
        errors.push({ path: 'recommendation', message: 'Donnez votre avis.' });
    }
    if (errors.length > 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Certaines valeurs sont invalides.',
        errors,
      );
    }
    const values = Object.values(input.scores);
    await this.repository.updateReview(review.id, {
      scores: input.scores,
      total: values.length > 0 ? values.reduce((a, b) => a + b, 0) : null,
      recommendation: input.recommendation,
      comment: input.comment ?? null,
      submittedAt: input.submit ? new Date() : null,
    });
    if (input.submit) {
      await this.audit.log({
        action: AdmissionsAudit.reviewSubmitted,
        entity: 'application_review',
        entityId: review.id,
        after: { scores: input.scores, recommendation: input.recommendation },
      });
    }
    return this.get(id);
  }

  // ─── Décision (proposée puis validée par une personne habilitée) ─────────────

  async proposeDecision(id: string, input: ProposeDecisionInput): Promise<ApplicationDetail> {
    const row = await this.application(id);
    if (!DECIDABLE_STATUSES.includes(row.status)) {
      throw conflict(
        'NOT_DECIDABLE',
        `Une décision ne peut pas être proposée pour un dossier « ${APPLICATION_STATUS_LABELS[row.status]} ».`,
      );
    }
    const decision = await this.repository.proposeDecision({
      institutionId: currentInstitutionId(),
      applicationId: id,
      decision: input.decision,
      reason: input.reason ?? null,
      proposedById: currentUserId(),
    });
    await this.audit.log({
      action: AdmissionsAudit.decisionProposed,
      entity: 'admission_decision',
      entityId: decision.id,
      after: { applicationId: id, ...input },
    });
    return this.get(id);
  }

  /** Validation humaine (CLAUDE.md §5.10) : applique la décision au dossier, ou l'écarte avec un motif. */
  async validateDecision(id: string, input: ValidateDecisionInput): Promise<ApplicationDetail> {
    const row = await this.application(id);
    const pending = await this.repository.pendingDecision(id);
    if (!pending) throw conflict('NO_PENDING_DECISION', 'Aucune décision n’attend de validation.');
    const target = pending.decision as ApplicationStatus;
    if (input.approve && !DECIDABLE_STATUSES.includes(row.status)) {
      throw conflict(
        'NOT_DECIDABLE',
        `Le dossier est « ${APPLICATION_STATUS_LABELS[row.status]} » : la décision ne peut plus s’appliquer.`,
      );
    }
    const changesStatus = input.approve && row.status !== target;
    await this.repository.tx(async (tx) => {
      const claimed = await this.repository.settleDecision(
        tx,
        pending.id,
        input.approve ? 'validate' : 'reject',
        currentUserId(),
      );
      if (!claimed) throw staleStatus();
      if (changesStatus) {
        const ok = await this.repository.transition(tx, {
          institutionId: currentInstitutionId(),
          applicationId: id,
          from: row.status,
          to: target,
          reason: input.reason ?? pending.reason,
          visibleToApplicant: true,
          actorUserId: currentUserId(),
        });
        if (!ok) throw staleStatus();
      }
      await this.audit.log(
        {
          action: input.approve
            ? AdmissionsAudit.decisionValidated
            : AdmissionsAudit.decisionRejected,
          entity: 'admission_decision',
          entityId: pending.id,
          before: { status: row.status, decision: pending.decision },
          after: { approve: input.approve, reason: input.reason },
        },
        tx,
      );
    });
    if (changesStatus) await this.notifier.statusChanged(row, target, input.reason ?? null);
    return this.get(id);
  }

  // ─── Conversion en inscription ───────────────────────────────────────────────

  /**
   * Transforme un candidat admis en étudiant : marque le dossier converti et publie `admission.accepted` dans la
   * même transaction (outbox). Idempotent : un second appel ne republie rien.
   */
  async convert(id: string): Promise<ApplicationDetail & { alreadyConverted: boolean }> {
    const row = await this.application(id);
    if (row.convertedAt) return { ...(await this.get(id)), alreadyConverted: true };
    if (row.status !== 'accepted') {
      throw conflict('NOT_ACCEPTED', 'Seul un candidat admis peut être inscrit.');
    }
    if (!row.programId) {
      throw conflict('NO_PROGRAM', 'Le dossier n’indique aucune formation.');
    }
    const campaign = await this.campaigns.campaign(row.campaignId);
    const entry = campaign.programs.find((p) => p.programId === row.programId);
    const payload: AdmissionAcceptedPayload = {
      applicationId: row.id,
      applicationNumber: row.number,
      applicantUserId: row.applicantUserId,
      academicYearId: campaign.academicYearId,
      programId: row.programId,
      levelId: row.levelId ?? entry?.levelId ?? null,
      identity: {
        firstName: row.firstName,
        lastName: row.lastName,
        birthDate: row.birthDate ? toIsoDate(row.birthDate) : null,
        birthPlace: row.birthPlace,
        sex: (row.sex as 'F' | 'M' | null) ?? null,
        nationality: row.nationality,
        address: row.address,
        phone: row.phone,
        email: row.email,
      },
      academic: {
        lastDiploma: row.lastDiploma,
        diplomaYear: row.diplomaYear,
        previousSchool: row.previousSchool,
        diplomaSeries: row.diplomaSeries,
        diplomaAverage: row.diplomaAverage ? Number(row.diplomaAverage) : null,
      },
      documents: row.documents
        .filter((d) => d.status !== 'rejected')
        .map((d) => ({ fileId: d.fileId, label: d.label, code: d.requiredDocument?.code ?? null })),
    };
    let converted = false;
    await this.repository.tx(async (tx) => {
      converted = await this.repository.markConverted(tx, id, currentUserId());
      if (!converted) return;
      await this.events.publish(tx, AdmissionsEvents.accepted, payload);
      await this.audit.log(
        {
          action: AdmissionsAudit.applicationConverted,
          entity: 'application',
          entityId: id,
          after: { programId: payload.programId, levelId: payload.levelId },
        },
        tx,
      );
    });
    return { ...(await this.get(id)), alreadyConverted: !converted };
  }

  // ─── Documents ───────────────────────────────────────────────────────────────

  letterData(row: ApplicationRow, academicYearName: string, input?: LetterInput): LetterData {
    return {
      number: row.number,
      firstName: row.firstName,
      lastName: row.lastName,
      sex: row.sex,
      campaignTitle: row.campaign.title,
      academicYearName,
      programName: row.program?.name ?? null,
      levelName: row.level?.name ?? null,
      feeAmount: row.feeAmount.toString(),
      submittedAt: row.submittedAt?.toISOString() ?? null,
      date: input?.date ?? null,
      time: input?.time ?? null,
      place: input?.place ?? null,
      note: input?.note ?? null,
    };
  }

  async letter(id: string, kind: AdmissionLetter, input: LetterInput): Promise<GeneratedDocument> {
    const row = await this.application(id);
    const required: Partial<Record<AdmissionLetter, ApplicationStatus[]>> = {
      admission: ['accepted'],
      refusal: ['refused'],
    };
    const allowed = required[kind];
    if (allowed && !allowed.includes(row.status)) {
      throw conflict(
        'LETTER_NOT_AVAILABLE',
        kind === 'admission'
          ? 'La lettre d’admission suppose une admission validée.'
          : 'La lettre de refus suppose un refus validé.',
      );
    }
    if (kind === 'acknowledgement' && !row.submittedAt) {
      throw conflict('LETTER_NOT_AVAILABLE', 'Le dossier n’a pas encore été déposé.');
    }
    const campaign = await this.campaigns.campaign(row.campaignId);
    const request = {
      template: LETTER_TEMPLATES[kind],
      data: this.letterData(row, campaign.academicYear.name, input),
      fileName: `${kind}-${row.number ?? row.id}.pdf`,
    };
    // Lettres de décision : documents officiels numérotés et vérifiables (module 08) ; les autres restent
    // de simples PDF (accusé de réception, convocation).
    const doc =
      kind === 'admission' || kind === 'refusal'
        ? (
            await this.documents.issue({
              ...request,
              holderName: `${row.lastName.toUpperCase()} ${row.firstName}`,
            })
          ).file
        : await this.documents.generate(request);
    await this.audit.log({
      action: AdmissionsAudit.letterGenerated,
      entity: 'application',
      entityId: id,
      after: { kind },
    });
    return doc;
  }

  /** Liste des admis d'une campagne, par formation (PDF signé). */
  async admittedList(campaignId: string): Promise<GeneratedDocument> {
    const campaign = await this.campaigns.campaign(campaignId);
    const [rows] = await this.repository.listApplications({ campaignId, status: 'accepted' }, [
      { lastName: 'asc' },
      { firstName: 'asc' },
    ]);
    const groups = new Map<string, AdmittedListData['groups'][number]>();
    for (const r of rows) {
      const name = r.program?.name ?? 'Formation non précisée';
      const group = groups.get(name) ?? { programName: name, rows: [] };
      group.rows.push({ number: r.number, lastName: r.lastName, firstName: r.firstName });
      groups.set(name, group);
    }
    const data: AdmittedListData = {
      campaignTitle: campaign.title,
      academicYearName: campaign.academicYear.name,
      groups: [...groups.values()].sort((a, b) => a.programName.localeCompare(b.programName, 'fr')),
    };
    return this.documents.generate({
      template: LETTER_TEMPLATES.admittedList,
      data,
      fileName: `admis-${campaign.title.replace(/[^\w-]+/g, '-').slice(0, 40)}.pdf`,
    });
  }
}

export function toListItem(row: ApplicationListRow): ApplicationListItem {
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    campaignId: row.campaignId,
    campaignTitle: row.campaign.title,
    programId: row.programId,
    programName: row.program?.name ?? null,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    feeAmount: row.feeAmount.toString(),
    feePaid: !!row.feePaidAt,
    pendingDecision: row.decisions[0]?.decision ?? null,
    converted: !!row.convertedAt,
  };
}

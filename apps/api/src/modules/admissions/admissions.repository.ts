import { Injectable } from '@nestjs/common';
import type {
  ApplicationStatus,
  CampaignStatus,
  Prisma,
  TenantTransactionClient,
} from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

export const campaignInclude = {
  academicYear: { select: { name: true } },
  programs: {
    include: {
      program: { select: { name: true, code: true } },
      level: { select: { name: true } },
    },
    orderBy: { program: { name: 'asc' } },
  },
  _count: { select: { applications: { where: { deletedAt: null, status: { not: 'draft' } } } } },
} satisfies Prisma.AdmissionCampaignInclude;

export type CampaignRow = Prisma.AdmissionCampaignGetPayload<{ include: typeof campaignInclude }>;

export const requiredDocumentInclude = {
  program: { select: { name: true } },
} satisfies Prisma.RequiredDocumentInclude;

export type RequiredDocumentRow = Prisma.RequiredDocumentGetPayload<{
  include: typeof requiredDocumentInclude;
}>;

export const applicationListInclude = {
  campaign: { select: { title: true } },
  program: { select: { name: true } },
  decisions: {
    where: { supersededAt: null, validatedAt: null },
    select: { decision: true },
  },
} satisfies Prisma.ApplicationInclude;

export type ApplicationListRow = Prisma.ApplicationGetPayload<{
  include: typeof applicationListInclude;
}>;

export const applicationInclude = {
  campaign: {
    select: {
      id: true,
      title: true,
      opensOn: true,
      closesOn: true,
      applicationFee: true,
      status: true,
      criteria: true,
      academicYearId: true,
    },
  },
  program: { select: { name: true } },
  level: { select: { name: true } },
  campus: { select: { name: true } },
  documents: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { requiredDocument: { select: { code: true } } },
  },
  history: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.ApplicationInclude;

export type ApplicationRow = Prisma.ApplicationGetPayload<{ include: typeof applicationInclude }>;

/** Accès Prisma du module 06 (CLAUDE.md §4) : campagnes, pièces exigées, candidatures et leur instruction. */
@Injectable()
export class AdmissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  // ─── Établissement (pages publiques) ─────────────────────────────────────────

  /** Établissement actif d'après son identifiant public (table hors isolation). */
  institutionBySlug(slug: string) {
    return this.prisma.db.institution.findFirst({
      where: { slug, status: 'active', deletedAt: null },
      select: { id: true, name: true, slug: true, city: true, logoFileId: true },
    });
  }

  /** Campus ouverts de l'établissement courant, proposés au candidat (contexte requis). */
  activeCampuses() {
    return this.prisma.db.campus.findMany({
      where: { archivedAt: null, deletedAt: null },
      orderBy: [{ isMain: 'desc' }, { name: 'asc' }],
      select: { id: true, name: true, city: true },
    });
  }

  // ─── Campagnes ───────────────────────────────────────────────────────────────

  listCampaigns(
    where: Prisma.AdmissionCampaignWhereInput,
    orderBy: Prisma.AdmissionCampaignOrderByWithRelationInput[],
    page?: { skip: number; take: number },
  ) {
    return Promise.all([
      this.prisma.db.admissionCampaign.findMany({
        where: { ...where, deletedAt: null },
        orderBy,
        include: campaignInclude,
        ...page,
      }),
      this.prisma.db.admissionCampaign.count({ where: { ...where, deletedAt: null } }),
    ]);
  }

  findCampaign(id: string) {
    return this.prisma.db.admissionCampaign.findFirst({
      where: { id, deletedAt: null },
      include: campaignInclude,
    });
  }

  countByStatus(campaignId: string) {
    return this.prisma.db.application.groupBy({
      by: ['status'],
      where: { campaignId, deletedAt: null },
      _count: { _all: true },
    });
  }

  createCampaign(data: Prisma.AdmissionCampaignUncheckedCreateInput) {
    return this.prisma.db.admissionCampaign.create({ data });
  }

  updateCampaign(id: string, data: Prisma.AdmissionCampaignUncheckedUpdateInput) {
    return this.prisma.db.admissionCampaign.update({ where: { id }, data });
  }

  setCampaignStatus(id: string, status: CampaignStatus, updatedById: string | null) {
    return this.prisma.db.admissionCampaign.update({
      where: { id },
      data: { status, updatedById },
    });
  }

  /** Programmes ayant des dossiers dans la campagne (on ne peut pas les retirer). */
  async programsWithApplications(campaignId: string): Promise<string[]> {
    const rows = await this.prisma.db.application.findMany({
      where: { campaignId, programId: { not: null }, deletedAt: null },
      distinct: ['programId'],
      select: { programId: true },
    });
    return rows.map((r) => r.programId!);
  }

  replacePrograms(
    institutionId: string,
    campaignId: string,
    programs: { programId: string; levelId: string | null; capacity: number | null }[],
  ) {
    return this.prisma.tx(async (tx) => {
      await tx.admissionCampaignProgram.deleteMany({ where: { campaignId } });
      if (programs.length > 0) {
        await tx.admissionCampaignProgram.createMany({
          data: programs.map((p) => ({ ...p, institutionId, campaignId })),
        });
      }
    });
  }

  // ─── Pièces exigées ──────────────────────────────────────────────────────────

  listRequiredDocuments(programIds?: (string | null)[]) {
    return this.prisma.db.requiredDocument.findMany({
      where: {
        deletedAt: null,
        ...(programIds
          ? {
              OR: [
                { programId: null },
                { programId: { in: programIds.filter((p): p is string => !!p) } },
              ],
            }
          : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
      include: requiredDocumentInclude,
    });
  }

  findRequiredDocument(id: string) {
    return this.prisma.db.requiredDocument.findFirst({
      where: { id, deletedAt: null },
      include: requiredDocumentInclude,
    });
  }

  createRequiredDocument(data: Prisma.RequiredDocumentUncheckedCreateInput) {
    return this.prisma.db.requiredDocument.create({ data });
  }

  updateRequiredDocument(id: string, data: Prisma.RequiredDocumentUncheckedUpdateInput) {
    return this.prisma.db.requiredDocument.update({ where: { id }, data });
  }

  // ─── Candidatures ────────────────────────────────────────────────────────────

  listApplications(
    where: Prisma.ApplicationWhereInput,
    orderBy: Prisma.ApplicationOrderByWithRelationInput[],
    page?: { skip: number; take: number },
  ) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.application.findMany({
        where: filter,
        orderBy,
        include: applicationListInclude,
        ...page,
      }),
      this.prisma.db.application.count({ where: filter }),
    ]);
  }

  findApplication(id: string, client?: TenantTransactionClient) {
    return (client ?? this.prisma.db).application.findFirst({
      where: { id, deletedAt: null },
      include: applicationInclude,
    });
  }

  /** Dossiers du candidat dans l'établissement courant. */
  applicantApplications(applicantUserId: string) {
    return this.prisma.db.application.findMany({
      where: { applicantUserId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: applicationInclude,
    });
  }

  activeApplication(campaignId: string, applicantUserId: string) {
    return this.prisma.db.application.findFirst({
      where: { campaignId, applicantUserId, deletedAt: null, status: { not: 'cancelled' } },
      select: { id: true },
    });
  }

  /** Nouveau brouillon, avec la première ligne de son historique. */
  /** Création dans une transaction (demande rapide : création et dépôt d'un seul tenant). */
  createApplicationIn(tx: TenantTransactionClient, data: Prisma.ApplicationUncheckedCreateInput) {
    return tx.application.create({ data });
  }

  createApplication(data: Prisma.ApplicationUncheckedCreateInput) {
    return this.prisma.tx(async (tx) => {
      const row = await tx.application.create({ data });
      await tx.applicationStatusHistory.create({
        data: {
          institutionId: row.institutionId,
          applicationId: row.id,
          fromStatus: null,
          toStatus: 'draft',
          actorUserId: data.applicantUserId,
        },
      });
      return row;
    });
  }

  updateApplication(id: string, data: Prisma.ApplicationUncheckedUpdateInput) {
    return this.prisma.db.application.update({ where: { id }, data });
  }

  /**
   * Change le statut si le dossier est toujours dans l'état attendu (deux agents ne peuvent pas se croiser) et
   * écrit l'historique. Renvoie false si le statut a changé entre-temps.
   */
  async transition(
    tx: TenantTransactionClient,
    input: {
      institutionId: string;
      applicationId: string;
      from: ApplicationStatus;
      to: ApplicationStatus;
      reason: string | null;
      visibleToApplicant: boolean;
      actorUserId: string | null;
      data?: Prisma.ApplicationUncheckedUpdateManyInput;
    },
  ): Promise<boolean> {
    const updated = await tx.application.updateMany({
      where: { id: input.applicationId, status: input.from, deletedAt: null },
      data: { ...input.data, status: input.to, updatedById: input.actorUserId },
    });
    if (updated.count !== 1) return false;
    await tx.applicationStatusHistory.create({
      data: {
        institutionId: input.institutionId,
        applicationId: input.applicationId,
        fromStatus: input.from,
        toStatus: input.to,
        reason: input.reason,
        visibleToApplicant: input.visibleToApplicant,
        actorUserId: input.actorUserId,
      },
    });
    return true;
  }

  /** Conversion unique : renvoie false si le dossier a déjà été converti. */
  async markConverted(
    tx: TenantTransactionClient,
    applicationId: string,
    actorUserId: string | null,
  ): Promise<boolean> {
    const updated = await tx.application.updateMany({
      where: { id: applicationId, status: 'accepted', convertedAt: null, deletedAt: null },
      data: { convertedAt: new Date(), convertedById: actorUserId },
    });
    return updated.count === 1;
  }

  /** Lien vers l'étudiant créé par le module 07 (consommateur de admission.accepted). */
  linkStudent(tx: TenantTransactionClient, applicationId: string, studentId: string) {
    return tx.application.updateMany({
      where: { id: applicationId, studentId: null },
      data: { studentId },
    });
  }

  // ─── Pièces déposées ─────────────────────────────────────────────────────────

  findDocument(applicationId: string, documentId: string) {
    return this.prisma.db.applicationDocument.findFirst({
      where: { id: documentId, applicationId, deletedAt: null },
    });
  }

  createDocument(
    tx: TenantTransactionClient,
    data: Prisma.ApplicationDocumentUncheckedCreateInput,
  ) {
    return tx.applicationDocument.create({ data });
  }

  /** Remplace la pièce précédente du même type (elle reste en base, retirée). */
  retireDocuments(tx: TenantTransactionClient, applicationId: string, requiredDocumentId: string) {
    return tx.applicationDocument.updateMany({
      where: { applicationId, requiredDocumentId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  removeDocument(id: string) {
    return this.prisma.db.applicationDocument.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  reviewDocument(
    id: string,
    data: { status: 'accepted' | 'rejected'; comment: string | null; reviewedById: string | null },
  ) {
    return this.prisma.db.applicationDocument.update({
      where: { id },
      data: { ...data, reviewedAt: new Date() },
    });
  }

  /** Nom, type et taille des fichiers déposés (table des fichiers du stockage). */
  fileInfos(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.db.storedFile.findMany({
      where: { id: { in: ids } },
      select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
    });
  }

  // ─── Évaluations et décisions ────────────────────────────────────────────────

  reviews(applicationId: string) {
    return this.prisma.db.applicationReview.findMany({
      where: { applicationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  findReview(applicationId: string, reviewerUserId: string) {
    return this.prisma.db.applicationReview.findFirst({ where: { applicationId, reviewerUserId } });
  }

  /** Affecte les évaluateurs : ajoute les nouveaux, retire ceux qui n'ont pas encore rendu leur évaluation. */
  assignReviewers(
    institutionId: string,
    applicationId: string,
    userIds: string[],
    assignedById: string | null,
  ) {
    return this.prisma.tx(async (tx) => {
      await tx.applicationReview.deleteMany({
        where: { applicationId, reviewerUserId: { notIn: userIds }, submittedAt: null },
      });
      const existing = await tx.applicationReview.findMany({
        where: { applicationId },
        select: { reviewerUserId: true },
      });
      const known = new Set(existing.map((r) => r.reviewerUserId));
      const added = userIds.filter((id) => !known.has(id));
      if (added.length > 0) {
        await tx.applicationReview.createMany({
          data: added.map((reviewerUserId) => ({
            institutionId,
            applicationId,
            reviewerUserId,
            assignedById,
          })),
        });
      }
      return added;
    });
  }

  updateReview(id: string, data: Prisma.ApplicationReviewUncheckedUpdateInput) {
    return this.prisma.db.applicationReview.update({ where: { id }, data });
  }

  decisions(applicationId: string) {
    return this.prisma.db.admissionDecision.findMany({
      where: { applicationId },
      orderBy: { proposedAt: 'desc' },
    });
  }

  pendingDecision(applicationId: string, client?: TenantTransactionClient) {
    return (client ?? this.prisma.db).admissionDecision.findFirst({
      where: { applicationId, supersededAt: null, validatedAt: null },
    });
  }

  /** Nouvelle proposition : la précédente (proposée ou validée) est remplacée et conservée. */
  proposeDecision(data: Prisma.AdmissionDecisionUncheckedCreateInput) {
    return this.prisma.tx(async (tx) => {
      await tx.admissionDecision.updateMany({
        where: { applicationId: data.applicationId, supersededAt: null },
        data: { supersededAt: new Date() },
      });
      return tx.admissionDecision.create({ data });
    });
  }

  /** Écarte les propositions en attente (dossier annulé). */
  supersedePendingDecisions(tx: TenantTransactionClient, applicationId: string) {
    return tx.admissionDecision.updateMany({
      where: { applicationId, supersededAt: null, validatedAt: null },
      data: { supersededAt: new Date() },
    });
  }

  /** Valide ou écarte une proposition encore en attente ; false si quelqu'un l'a déjà traitée. */
  async settleDecision(
    tx: TenantTransactionClient,
    decisionId: string,
    outcome: 'validate' | 'reject',
    actorUserId: string | null,
  ): Promise<boolean> {
    const updated = await tx.admissionDecision.updateMany({
      where: { id: decisionId, supersededAt: null, validatedAt: null },
      data:
        outcome === 'validate'
          ? { validatedById: actorUserId, validatedAt: new Date() }
          : { supersededAt: new Date() },
    });
    return updated.count === 1;
  }

  // ─── Utilisateurs ────────────────────────────────────────────────────────────

  userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve([]);
    return this.prisma.db.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, firstName: true, lastName: true },
    });
  }

  /** Membres actifs de l'établissement dont un rôle accorde `permission`. */
  async usersWithPermission(permission: string) {
    const roles = await this.prisma.db.userRole.findMany({
      where: {
        role: { deletedAt: null, permissions: { some: { permission: { code: permission } } } },
        user: { status: 'active', deletedAt: null },
      },
      select: { user: { select: { id: true, firstName: true, lastName: true } } },
    });
    const users = new Map(roles.map((r) => [r.user.id, r.user]));
    if (users.size === 0) return [];
    const members = await this.prisma.db.userInstitution.findMany({
      where: { userId: { in: [...users.keys()] }, status: 'active' },
      select: { userId: true },
    });
    return members.map((m) => users.get(m.userId)!);
  }

  /** Indicateurs du tableau de bord. */
  async kpis() {
    const [open, submitted, toDecide, accepted] = await Promise.all([
      this.prisma.db.admissionCampaign.count({ where: { status: 'published', deletedAt: null } }),
      this.prisma.db.application.count({
        where: { deletedAt: null, status: { in: ['submitted', 'under_review', 'shortlisted'] } },
      }),
      this.prisma.db.admissionDecision.count({ where: { supersededAt: null, validatedAt: null } }),
      this.prisma.db.application.count({
        where: { deletedAt: null, status: 'accepted', convertedAt: null },
      }),
    ]);
    return { open, submitted, toDecide, accepted };
  }
}

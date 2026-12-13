import { Injectable } from '@nestjs/common';
import type { AlumniJobOffer, Prisma } from '@educore/database';
import type {
  AlumniOfferDto,
  AlumniOfferInput,
  AlumniOfferListQuery,
  PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  paginated,
  skipTake,
  toIsoDate,
  todayIso,
} from '../../core/common';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { AlumniAudit, AlumniEvents, type OfferPublishedPayload } from './alumni.permissions';
import { AlumniRepository } from './alumni.repository';

type OfferRow = AlumniJobOffer & { program: { name: string } | null };

function offerDto(row: OfferRow): AlumniOfferDto {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    title: row.title,
    organization: row.organization,
    location: row.location,
    description: row.description,
    programId: row.programId,
    programName: row.program?.name ?? null,
    contactEmail: row.contactEmail,
    applyUrl: row.applyUrl,
    closesOn: row.closesOn ? toIsoDate(row.closesOn) : null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Offres d'emploi et de stage publiées par l'établissement (module 23c) : brouillon, publication (les anciens
 * qui l'ont accepté sont prévenus, événement alumni.offer_published), clôture. Les anciens n'en publient pas en V1.
 */
@Injectable()
export class OffersService {
  constructor(
    private readonly repository: AlumniRepository,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  private async offer(id: string): Promise<OfferRow> {
    const row = await this.repository.findOffer(id);
    if (!row) throw notFound('Offre introuvable.');
    return row;
  }

  private async checkProgram(programId: string | null | undefined): Promise<void> {
    if (programId && !(await this.repository.findProgram(programId)))
      throw notFound('Formation introuvable.');
  }

  private data(input: AlumniOfferInput) {
    return {
      kind: input.kind,
      title: input.title,
      organization: input.organization,
      location: input.location ?? null,
      description: input.description,
      programId: input.programId ?? null,
      contactEmail: input.contactEmail ?? null,
      applyUrl: input.applyUrl ?? null,
      closesOn: input.closesOn ? fromIsoDate(input.closesOn) : null,
    };
  }

  async list(query: AlumniOfferListQuery): Promise<PaginatedResult<AlumniOfferDto>> {
    const where: Prisma.AlumniJobOfferWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { organization: { contains: query.q, mode: 'insensitive' } },
              { location: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listOffers(where, skip, take);
    return paginated(rows.map(offerDto), total, query);
  }

  /** Offres ouvertes visibles d'un ancien : publiées, non échues, pour tous ou pour l'une de ses formations. */
  async forAlumni(
    query: AlumniOfferListQuery,
    programIds: string[],
  ): Promise<PaginatedResult<AlumniOfferDto>> {
    const where: Prisma.AlumniJobOfferWhereInput = {
      status: 'published',
      AND: [
        { OR: [{ closesOn: null }, { closesOn: { gte: fromIsoDate(todayIso()) } }] },
        { OR: [{ programId: null }, { programId: { in: programIds } }] },
      ],
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { organization: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listOffers(where, skip, take);
    return paginated(rows.map(offerDto), total, query);
  }

  async create(input: AlumniOfferInput): Promise<AlumniOfferDto> {
    await this.checkProgram(input.programId);
    const row = await this.repository.createOffer({
      ...this.data(input),
      institutionId: currentInstitutionId(),
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: AlumniAudit.offerCreated,
      entity: 'alumni_offer',
      entityId: row.id,
      after: { title: row.title, kind: row.kind },
    });
    return offerDto(row);
  }

  async update(id: string, input: AlumniOfferInput): Promise<AlumniOfferDto> {
    const before = await this.offer(id);
    if (before.status === 'closed') throw conflict('OFFER_CLOSED', 'Cette offre est close.');
    await this.checkProgram(input.programId);
    const row = await this.repository.updateOffer(null, id, {
      ...this.data(input),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: AlumniAudit.offerUpdated,
      entity: 'alumni_offer',
      entityId: id,
      before: { title: before.title },
      after: { title: row.title },
    });
    return offerDto(row);
  }

  async publish(id: string): Promise<AlumniOfferDto> {
    const before = await this.offer(id);
    if (before.status !== 'draft')
      throw conflict('OFFER_ALREADY_PUBLISHED', 'Cette offre est déjà publiée ou close.');
    if (before.closesOn && toIsoDate(before.closesOn) < todayIso())
      throw conflict('OFFER_EXPIRED', 'La date limite de cette offre est déjà passée.');
    const row = await this.repository.tx(async (tx) => {
      const updated = await this.repository.updateOffer(tx, id, {
        status: 'published',
        publishedAt: new Date(),
        updatedById: currentUserId(),
      });
      const recipients = await this.repository.offerRecipients(tx, before.programId);
      const payload: OfferPublishedPayload = {
        offerId: id,
        title: updated.title,
        kind: updated.kind,
        organization: updated.organization,
        location: updated.location,
        recipientIds: recipients.map((r) => r.userId),
      };
      await this.events.publish(tx, AlumniEvents.offerPublished, payload);
      await this.audit.log(
        {
          action: AlumniAudit.offerPublished,
          entity: 'alumni_offer',
          entityId: id,
          after: { recipients: recipients.length },
        },
        tx,
      );
      return updated;
    });
    return offerDto(row);
  }

  async close(id: string): Promise<AlumniOfferDto> {
    const before = await this.offer(id);
    if (before.status !== 'published')
      throw conflict('OFFER_NOT_PUBLISHED', 'Seule une offre publiée peut être close.');
    const row = await this.repository.updateOffer(null, id, {
      status: 'closed',
      updatedById: currentUserId(),
    });
    await this.audit.log({ action: AlumniAudit.offerClosed, entity: 'alumni_offer', entityId: id });
    return offerDto(row);
  }
}

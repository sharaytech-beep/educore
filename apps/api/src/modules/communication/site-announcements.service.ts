import { Injectable } from '@nestjs/common';
import type { SiteAnnouncement } from '@educore/database';
import type {
  PublicSiteAnnouncementDto,
  SiteAnnouncementDto,
  SiteAnnouncementInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { PermissionService } from '../../core/auth/permission.service';
import {
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  toIsoDate,
  todayIso,
} from '../../core/common';
import { withTenant } from '../../core/context/request-context';
import { CommunicationAudit } from './communication.permissions';
import { SiteAnnouncementsRepository } from './site-announcements.repository';

function isVisible(row: SiteAnnouncement, today: string): boolean {
  return (
    row.active &&
    (!row.startsOn || toIsoDate(row.startsOn) <= today) &&
    (!row.endsOn || toIsoDate(row.endsOn) >= today)
  );
}

function toDto(row: SiteAnnouncement, today: string): SiteAnnouncementDto {
  return {
    id: row.id,
    text: row.text,
    textEn: row.textEn,
    href: row.href,
    startsOn: row.startsOn ? toIsoDate(row.startsOn) : null,
    endsOn: row.endsOn ? toIsoDate(row.endsOn) : null,
    position: row.position,
    active: row.active,
    visibleToday: isVisible(row, today),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const optionalDate = (v: string | null | undefined) => (v ? fromIsoDate(v) : null);

/**
 * Bandeau d'annonces du site public (D-92) : géré dans EDUCORE, lu sans session par le site de l'établissement.
 * Remplace les annonces écrites dans le code du site (CLAUDE.md §5.3). Supprimer une annonce est permis (ce n'est
 * pas une donnée officielle) et tracé dans le journal d'audit.
 */
@Injectable()
export class SiteAnnouncementsService {
  constructor(
    private readonly repository: SiteAnnouncementsRepository,
    private readonly permissions: PermissionService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<SiteAnnouncementDto[]> {
    const today = todayIso();
    return (await this.repository.list()).map((r) => toDto(r, today));
  }

  async create(input: SiteAnnouncementInput): Promise<SiteAnnouncementDto> {
    const max = (await this.repository.nextPosition())._max.position;
    const row = await this.repository.create({
      institutionId: currentInstitutionId(),
      text: input.text,
      textEn: input.textEn || null,
      href: input.href ?? null,
      startsOn: optionalDate(input.startsOn),
      endsOn: optionalDate(input.endsOn),
      position: input.position ?? (max === null ? 10 : max + 10),
      active: input.active ?? true,
      createdById: currentUserId(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: CommunicationAudit.siteAnnouncementCreated,
      entity: 'site_announcement',
      entityId: row.id,
      after: input,
    });
    return toDto(row, todayIso());
  }

  async update(id: string, input: SiteAnnouncementInput): Promise<SiteAnnouncementDto> {
    const before = await this.repository.find(id);
    if (!before) throw notFound('Annonce introuvable.');
    const row = await this.repository.update(id, {
      text: input.text,
      textEn: input.textEn || null,
      href: input.href ?? null,
      startsOn: optionalDate(input.startsOn),
      endsOn: optionalDate(input.endsOn),
      position: input.position ?? before.position,
      active: input.active ?? before.active,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: CommunicationAudit.siteAnnouncementUpdated,
      entity: 'site_announcement',
      entityId: id,
      before: toDto(before, todayIso()),
      after: input,
    });
    return toDto(row, todayIso());
  }

  async remove(id: string): Promise<void> {
    const before = await this.repository.find(id);
    if (!before) throw notFound('Annonce introuvable.');
    await this.repository.delete(id);
    await this.audit.log({
      action: CommunicationAudit.siteAnnouncementDeleted,
      entity: 'site_announcement',
      entityId: id,
      before: toDto(before, todayIso()),
    });
  }

  /** Pour le site, sans session : annonces visibles aujourd'hui ; aucune si le module Communication est désactivé. */
  async publicList(slug: string): Promise<PublicSiteAnnouncementDto[]> {
    const institution = await this.repository.institutionBySlug(slug);
    if (!institution) throw notFound('Établissement introuvable.');
    return withTenant(institution.id, async () => {
      if ((await this.permissions.disabledModules(institution.id)).has('communication')) return [];
      return this.repository.visibleOn(fromIsoDate(todayIso()));
    });
  }
}

import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Annonces du bandeau du site public (D-92) : accès Prisma seulement ici. */
@Injectable()
export class SiteAnnouncementsRepository {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.db.siteAnnouncement.findMany({
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** Actives et dans leur période à la date `today` (date de Dakar). */
  visibleOn(today: Date) {
    return this.prisma.db.siteAnnouncement.findMany({
      where: {
        active: true,
        OR: [{ startsOn: null }, { startsOn: { lte: today } }],
        AND: [{ OR: [{ endsOn: null }, { endsOn: { gte: today } }] }],
      },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { text: true, textEn: true, href: true },
      take: 20,
    });
  }

  find(id: string) {
    return this.prisma.db.siteAnnouncement.findFirst({ where: { id } });
  }

  nextPosition() {
    return this.prisma.db.siteAnnouncement.aggregate({ _max: { position: true } });
  }

  create(data: Prisma.SiteAnnouncementUncheckedCreateInput) {
    return this.prisma.db.siteAnnouncement.create({ data });
  }

  update(id: string, data: Prisma.SiteAnnouncementUncheckedUpdateInput) {
    return this.prisma.db.siteAnnouncement.update({ where: { id }, data });
  }

  delete(id: string) {
    return this.prisma.db.siteAnnouncement.delete({ where: { id } });
  }

  institutionBySlug(slug: string) {
    return this.prisma.db.institution.findFirst({
      where: { slug, status: 'active', deletedAt: null },
      select: { id: true },
    });
  }
}

import { Injectable } from '@nestjs/common';
import type { Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/** Notifications de l'établissement courant ; chaque requête est aussi filtrée sur le destinataire. */
@Injectable()
export class NotificationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, params: { unread?: boolean; skip: number; take: number }) {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(params.unread ? { readAt: null } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.db.notification.count({ where }),
      this.prisma.db.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.take,
      }),
    ]);
    return { total, rows };
  }

  unreadCount(userId: string) {
    return this.prisma.db.notification.count({ where: { userId, readAt: null } });
  }

  latest(userId: string, take: number) {
    return this.prisma.db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  /** Marque comme lue une notification du destinataire ; 0 si elle n'est pas à lui (ou pas dans l'établissement). */
  async markRead(userId: string, id: string): Promise<number> {
    const result = await this.prisma.db.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    const exists = await this.prisma.db.notification.count({ where: { id, userId } });
    return result.count + exists;
  }

  markAllRead(userId: string) {
    return this.prisma.db.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  create(
    data: Array<
      Omit<Prisma.NotificationUncheckedCreateInput, 'institutionId'> & { institutionId: string }
    >,
    tx?: TenantTransactionClient,
  ) {
    return (tx ?? this.prisma.db).notification.createMany({ data });
  }
}

import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  NotificationDto,
  NotificationListQuery,
  NotificationSummary,
  PaginatedResult,
} from '@educore/validation';
import type { Notification, TenantTransactionClient } from '@educore/database';
import { currentInstitutionId, notFound, paginated, skipTake } from '../../core/common';
import { requireContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { NotificationStream } from './notification-stream';
import { NotificationsRepository } from './notifications.repository';

function dto(row: Notification): NotificationDto {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function currentUser(): string {
  const id = requireContext().userId;
  if (!id)
    throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Vous devez être connecté.');
  return id;
}

export interface NewNotification {
  userIds: string[];
  category: string;
  title: string;
  body?: string | null;
  /** Chemin interne (ex. /etudiants/…) ; jamais une adresse externe. */
  link?: string | null;
}

/**
 * Notifications de l'utilisateur connecté dans l'établissement courant (cloche du header).
 * Contrat public : `notify()` (notification interne seule). Les envois par événement, avec modèles, préférences
 * et canaux externes, passent par le module communication (16), qui l'appelle.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly repository: NotificationsRepository,
    private readonly stream: NotificationStream,
  ) {}

  async summary(): Promise<NotificationSummary> {
    if (!requireContext().institutionId) return { unread: 0, latest: [] };
    const userId = currentUser();
    const [unread, latest] = await Promise.all([
      this.repository.unreadCount(userId),
      this.repository.latest(userId, 8),
    ]);
    return { unread, latest: latest.map(dto) };
  }

  async list(query: NotificationListQuery): Promise<PaginatedResult<NotificationDto>> {
    currentInstitutionId();
    const { total, rows } = await this.repository.list(currentUser(), {
      unread: query.unread,
      ...skipTake(query),
    });
    return paginated(rows.map(dto), total, query);
  }

  async markRead(id: string): Promise<void> {
    currentInstitutionId();
    if ((await this.repository.markRead(currentUser(), id)) === 0) {
      throw notFound('Notification introuvable.');
    }
  }

  async markAllRead(): Promise<void> {
    currentInstitutionId();
    await this.repository.markAllRead(currentUser());
  }

  /** Notifications au contenu propre à chaque destinataire (module 16), dans la transaction de l'appelant. */
  async notifyEach(
    items: {
      userId: string;
      category: string;
      title: string;
      body: string | null;
      link: string | null;
    }[],
    tx?: TenantTransactionClient,
  ): Promise<void> {
    if (items.length === 0) return;
    for (const i of items) {
      if (i.link && !/^\/($|[^/\\])/.test(i.link))
        throw new Error('Lien de notification externe refusé.');
    }
    const institutionId = currentInstitutionId();
    await this.repository.create(
      items.map((i) => ({ institutionId, ...i })),
      tx,
    );
    this.stream.ping(
      institutionId,
      items.map((i) => i.userId),
    );
  }

  /** Crée les notifications ; avec `tx`, dans la transaction de l'appelant (rien si elle est annulée). */
  async notify(input: NewNotification, tx?: TenantTransactionClient): Promise<void> {
    if (input.link && !/^\/($|[^/\\])/.test(input.link))
      throw new Error('Lien de notification externe refusé.');
    const institutionId = currentInstitutionId();
    await this.repository.create(
      [...new Set(input.userIds)].map((userId) => ({
        institutionId,
        userId,
        category: input.category,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
      })),
      tx,
    );
    this.stream.ping(institutionId, input.userIds);
  }
}

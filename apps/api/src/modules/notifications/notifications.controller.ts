import {
  Controller,
  Get,
  HttpCode,
  type MessageEvent,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { defer, interval, merge, of, switchMap, map, type Observable } from 'rxjs';
import { notificationListQuerySchema, type NotificationListQuery } from '@educore/validation';
import { Authenticated } from '../../core/auth/decorators';
import { currentContext, runWithContext } from '../../core/context/request-context';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { NotificationStream } from './notification-stream';
import { NotificationsService } from './notifications.service';

/** Chacun ne voit et ne modifie que ses propres notifications : aucune permission particulière. */
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly stream: NotificationStream,
  ) {}

  /**
   * Flux temps réel de la cloche (SSE) : le compteur et les dernières notifications à l'ouverture, à chaque
   * nouvelle notification, et toutes les 30 secondes (rattrapage entre instances, maintien de la connexion).
   */
  @Authenticated()
  @Sse('stream')
  live(): Observable<MessageEvent> {
    const ctx = { ...currentContext() };
    if (!ctx.institutionId || !ctx.userId) return of({ data: { unread: 0, latest: [] } });
    return merge(of(0), this.stream.for(ctx.institutionId, ctx.userId), interval(30_000)).pipe(
      switchMap(() => defer(() => runWithContext(ctx, () => this.notifications.summary()))),
      map((summary) => ({ data: summary })),
    );
  }

  @Authenticated()
  @Get('summary')
  summary() {
    return this.notifications.summary();
  }

  @Authenticated()
  @Get()
  list(@Query(new ZodValidationPipe(notificationListQuerySchema)) query: NotificationListQuery) {
    return this.notifications.list(query);
  }

  @Authenticated()
  @Post('read-all')
  @HttpCode(204)
  markAllRead() {
    return this.notifications.markAllRead();
  }

  @Authenticated()
  @Post(':id/read')
  @HttpCode(204)
  markRead(@Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(id);
  }
}

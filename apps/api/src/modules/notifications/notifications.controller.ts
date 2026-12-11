import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { notificationListQuerySchema, type NotificationListQuery } from '@educore/validation';
import { Authenticated } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

/** Chacun ne voit et ne modifie que ses propres notifications : aucune permission particulière. */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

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

import { Module } from '@nestjs/common';
import { NotificationStream } from './notification-stream';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';

/** Notifications dans l'application (cloche). Contrat public : NotificationsService.notify(). */
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsRepository, NotificationsService, NotificationStream],
  exports: [NotificationsService],
})
export class NotificationsModule {}

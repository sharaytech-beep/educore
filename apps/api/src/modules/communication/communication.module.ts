import { Module } from '@nestjs/common';
import { NotificationChannels } from '../../integrations/notifications/notification-channels';
import { InstitutionModule } from '../institution/institution.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TeachersModule } from '../teachers/teachers.module';
import { AnnouncementsService } from './announcements.service';
import { CommunicationController } from './communication.controller';
import { CommunicationRepository } from './communication.repository';
import { CommunicationService } from './communication.service';
import { CommunicationSubscribers } from './communication.subscribers';
import { DeliveryWorker } from './delivery.worker';
import { MessagingService } from './messaging.service';
import { CommunicationTemplatesService } from './templates.service';

/**
 * Module 16 — communication et notifications. Contrat public : CommunicationService.dispatch() (envoi lié à un
 * événement, dans la transaction de l'appelant) et NotificationChannels (état des canaux).
 */
@Module({
  imports: [NotificationsModule, InstitutionModule, TeachersModule],
  controllers: [CommunicationController],
  providers: [
    NotificationChannels,
    CommunicationRepository,
    CommunicationService,
    CommunicationSubscribers,
    CommunicationTemplatesService,
    AnnouncementsService,
    MessagingService,
    DeliveryWorker,
  ],
  exports: [CommunicationService, NotificationChannels],
})
export class CommunicationModule {}

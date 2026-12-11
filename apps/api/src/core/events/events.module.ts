import { Global, Module } from '@nestjs/common';
import { DomainEventsService } from './domain-events.service';
import { EventsRepository } from './events.repository';

/** Événements métier entre modules (D-09), disponibles partout. */
@Global()
@Module({
  providers: [EventsRepository, DomainEventsService],
  exports: [DomainEventsService],
})
export class EventsModule {}

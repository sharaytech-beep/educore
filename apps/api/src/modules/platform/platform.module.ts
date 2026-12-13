import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { PlatformController } from './platform.controller';
import { PlatformRepository } from './platform.repository';
import { PlatformService } from './platform.service';
import { SubscriptionsService } from './subscriptions.service';

/** Console du Super Admin (module 19) : établissements, modules, offres, abonnements, statistiques, journal. */
@Module({
  imports: [AuthModule],
  controllers: [PlatformController],
  providers: [PlatformRepository, PlatformService, SubscriptionsService],
})
export class PlatformModule {}

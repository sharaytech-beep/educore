import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from './core/config/config.module';
import type { Env } from './core/config/env';
import { DatabaseModule } from './core/database/database.module';
import { HealthModule } from './core/health/health.module';
import { LoggerModule } from './core/logger/logger.module';
import { RedisModule } from './core/redis/redis.module';

/**
 * Module racine. Les modules métier (apps/api/src/modules/*) sont ajoutés ici, un par un, à partir du module 01.
 */
@Module({})
export class AppModule {
  static register(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(env), LoggerModule, DatabaseModule, RedisModule, HealthModule],
    };
  }
}

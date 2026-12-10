import { DynamicModule, Global, Module } from '@nestjs/common';
import type { Env } from './env';

/** Jeton d'injection de la configuration validée. */
export const ENV = Symbol('ENV');

@Global()
@Module({})
export class ConfigModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: ConfigModule,
      providers: [{ provide: ENV, useValue: env }],
      exports: [ENV],
    };
  }
}

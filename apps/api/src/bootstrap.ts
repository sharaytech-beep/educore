import type { INestApplication } from '@nestjs/common';
import type { Express } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { Env } from './core/config/env';
import { ApiExceptionFilter } from './core/errors/api-exception.filter';

export const API_PREFIX = 'api/v1';

/** Réglages communs à l'application réelle et aux tests d'intégration. */
export function configureApp(app: INestApplication, env: Env): INestApplication {
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalFilters(new ApiExceptionFilter());
  app.use(helmet());

  const express = app.getHttpAdapter().getInstance() as Express;
  express.disable('x-powered-by');
  if (env.TRUST_PROXY) express.set('trust proxy', 1);

  app.enableShutdownHooks();
  return app;
}

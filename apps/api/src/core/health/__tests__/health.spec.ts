import 'reflect-metadata';
import { Body, Controller, Get, HttpStatus, INestApplication, Module, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { z } from 'zod';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../../app.module';
import { configureApp } from '../../../bootstrap';
import { Public } from '../../auth/decorators';
import { loadEnv } from '../../config/env';
import { ApiException } from '../../errors/api-exception';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { ZodValidationPipe } from '../../validation/zod-validation.pipe';

const env = loadEnv({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://test:test@localhost:5999/test',
  REDIS_URL: 'redis://localhost:6999',
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  FILES_ENCRYPTION_KEY: Buffer.alloc(32, 2).toString('base64'),
});

/** Doublures contrôlables : on simule une base ou un Redis en panne sans dépendre d'un vrai service. */
const fakeDb = {
  up: true,
  db: {},
  ping: async () => {
    if (!fakeDb.up) throw new Error('down');
  },
  onModuleDestroy: async () => undefined,
};
const fakeRedis = {
  up: true,
  ping: async () => {
    if (!fakeRedis.up) throw new Error('down');
  },
  onModuleInit: () => undefined,
  onModuleDestroy: async () => undefined,
};

/** Routes de test uniquement, pour vérifier le format standard des erreurs. */
@Public()
@Controller('test-errors')
class ErrorsTestController {
  @Get('business')
  business(): never {
    throw new ApiException(
      HttpStatus.CONFLICT,
      'INVOICE_ALREADY_PAID',
      'Cette facture est déjà payée.',
    );
  }

  @Get('crash')
  crash(): never {
    throw new Error('détail interne secret');
  }

  @Post('validate')
  validate(
    @Body(new ZodValidationPipe(z.object({ amount: z.number().int() }))) body: { amount: number },
  ) {
    return body;
  }
}

@Module({ controllers: [ErrorsTestController] })
class ErrorsTestModule {}

describe('API : santé et format des erreurs', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register(env), ErrorsTestModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fakeDb)
      .overrideProvider(RedisService)
      .useValue(fakeRedis)
      .compile();
    app = configureApp(moduleRef.createNestApplication({ logger: false }), env);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    fakeDb.up = true;
    fakeRedis.up = true;
  });

  it('GET /api/v1/health/live répond toujours 200', async () => {
    fakeDb.up = false;
    const res = await request(app.getHttpServer()).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /api/v1/health répond 200 quand la base et Redis répondent', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
  });

  it('GET /api/v1/health répond 503 si la base est en panne', async () => {
    fakeDb.up = false;
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', checks: { database: 'error', redis: 'ok' } });
  });

  it('GET /api/v1/health répond 503 si Redis est en panne', async () => {
    fakeRedis.up = false;
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body.checks).toEqual({ database: 'ok', redis: 'error' });
  });

  it('une route inconnue renvoie 404 au format standard, en français', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/nexiste-pas');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Ressource introuvable.' } });
  });

  it('une route hors du préfixe /api/v1 est introuvable', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(404);
  });

  it('une erreur métier garde son code et son message', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/test-errors/business');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'INVOICE_ALREADY_PAID', message: 'Cette facture est déjà payée.' },
    });
  });

  it('une erreur inattendue renvoie 500 sans détail interne', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/test-errors/crash');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });

  it('une validation Zod échouée renvoie 400 VALIDATION_ERROR avec le détail des champs', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/test-errors/validate')
      .send({ amount: 10.5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('amount');
  });

  it('ajoute les en-têtes de sécurité et un identifiant de requête', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/live');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toMatch(/^[\w-]{8,64}$/);
  });
});

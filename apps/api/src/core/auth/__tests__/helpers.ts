import { tmpdir } from 'node:os';
import { join } from 'node:path';
/**
 * Banc d'essai des tests d'intégration du socle : application Nest complète sur la base de test,
 * e-mails capturés, Redis simulé, données créées avec des identifiants uniques (pas de vidage de la base).
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  hashPassword,
  PrismaClient,
  provisionDefaultRoles,
  syncPermissionCatalog,
} from '@educore/database';
import request from 'supertest';
import { AppModule } from '../../../app.module';
import { configureApp } from '../../../bootstrap';
import { loadEnv, type Env } from '../../config/env';
import { MailService, type MailMessage } from '../../mail/mail.service';
import { RedisService } from '../../redis/redis.service';
import { codeHash } from '../mfa.service';

export const PASSWORD = 'Motdepasse-2026';

export function testEnv(overrides: Record<string, string> = {}): Env {
  const appUrl = process.env.DATABASE_URL_TEST;
  if (!appUrl || !process.env.DATABASE_URL_TEST_MIGRATIONS) {
    throw new Error(
      'DATABASE_URL_TEST et DATABASE_URL_TEST_MIGRATIONS sont obligatoires (voir .env.example).',
    );
  }
  return loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: appUrl,
    REDIS_URL: 'redis://localhost:6999',
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64'),
    FILES_ENCRYPTION_KEY: Buffer.alloc(32, 8).toString('base64'),
    FILES_STORAGE_DIR: join(tmpdir(), 'educore-test-files'),
    APP_URL: 'http://localhost:3000',
    LOGIN_IP_MAX_FAILURES: '100000',
    RATE_LIMIT_FACTOR: '1000',
    EVENTS_POLL_MS: '0',
    FINANCE_JOBS_MS: '0',
    NOTIFICATIONS_POLL_MS: '0',
    ...overrides,
  });
}

export class FakeMail {
  sent: MailMessage[] = [];
  /** true : l'envoi échoue (serveur SMTP injoignable). */
  failing = false;
  async send(message: MailMessage): Promise<void> {
    if (this.failing) throw new Error('SMTP injoignable');
    this.sent.push(message);
  }
  /** Dernier code de connexion envoyé à cette adresse (D-84). */
  lastCode(to: string): string {
    const message = [...this.sent].reverse().find((m) => m.to === to);
    const code = message?.text.match(/Code de connexion : (\d{6})/)?.[1];
    if (!code) throw new Error(`Aucun code envoyé à ${to}.`);
    return code;
  }
  /** Jeton du dernier lien envoyé à cette adresse. */
  lastToken(to: string): string {
    const message = [...this.sent].reverse().find((m) => m.to === to);
    const token = message?.text.match(/token=([A-Za-z0-9_-]+)/)?.[1];
    if (!token) throw new Error(`Aucun lien envoyé à ${to}.`);
    return token;
  }
}

const fakeRedis = {
  ping: async () => undefined,
  onModuleInit: () => undefined,
  onModuleDestroy: async () => undefined,
};

export async function createTestApp(
  env: Env,
  mail: FakeMail,
  extraModules: unknown[] = [],
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(env), ...(extraModules as never[])],
  })
    .overrideProvider(RedisService)
    .useValue(fakeRedis)
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();
  const app = configureApp(moduleRef.createNestApplication({ logger: false, rawBody: true }), env);
  await app.init();
  return app;
}

/** Données de test : établissements, rôles, utilisateurs. Écrites avec le compte propriétaire (hors RLS). */
export class Fixtures {
  readonly owner = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL_TEST_MIGRATIONS });
  readonly run = randomUUID().slice(0, 8);
  private passwordHash?: string;

  constructor(private readonly env: Env) {}

  email(label: string): string {
    return `${label}-${this.run}@test.local`;
  }

  async institution(label: string) {
    await syncPermissionCatalog(this.owner);
    const institution = await this.owner.institution.create({
      data: { name: `${label} ${this.run}`, slug: `${label.toLowerCase()}-${this.run}` },
    });
    const roles = await provisionDefaultRoles(this.owner, institution.id);
    return { id: institution.id, roles };
  }

  async user(
    label: string,
    options: {
      memberOf?: Array<{ institutionId: string; roleId: string }>;
      mfa?: boolean;
      platformAdmin?: boolean;
      mustChangePassword?: boolean;
      emailVerified?: boolean;
    } = {},
  ) {
    this.passwordHash ??= await hashPassword(PASSWORD);
    const user = await this.owner.user.create({
      data: {
        email: this.email(label),
        firstName: label,
        lastName: 'Test',
        passwordHash: this.passwordHash,
        isPlatformAdmin: options.platformAdmin ?? false,
        mustChangePassword: options.mustChangePassword ?? false,
        emailVerifiedAt: options.emailVerified === false ? null : new Date(),
      },
    });
    for (const m of options.memberOf ?? []) {
      await this.owner.userInstitution.create({
        data: { institutionId: m.institutionId, userId: user.id, status: 'active' },
      });
      await this.owner.userRole.create({
        data: { institutionId: m.institutionId, userId: user.id, roleId: m.roleId },
      });
    }
    return { id: user.id, email: user.email, secret: null as string | null };
  }

  /**
   * Pose un code de connexion connu sur la dernière session ouverte de l'utilisateur (le vrai code part par e-mail,
   * D-84) : permet aux tests de passer le second facteur sans lire la boîte de réception.
   */
  async loginCode(user: { id: string }, code = '424242'): Promise<string> {
    const session = await this.owner.userSession.findFirst({
      where: { userId: user.id, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!session) throw new Error('Aucune session ouverte.');
    await this.owner.userSession.update({
      where: { id: session.id },
      data: {
        mfaCodeHash: codeHash(session.id, code),
        mfaCodeExpiresAt: new Date(Date.now() + 600_000),
        mfaCodeAttempts: 0,
      },
    });
    return code;
  }

  async close(): Promise<void> {
    await this.owner.$disconnect();
  }
}

/** Connexion complète (mot de passe, puis code MFA si nécessaire) : renvoie un agent qui garde le cookie. */
export async function signIn(
  app: INestApplication,
  fixtures: Fixtures,
  user: { id: string; email: string; secret: string | null },
) {
  const agent = request.agent(app.getHttpServer());
  const login = await agent
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: PASSWORD });
  if (login.status !== 200)
    throw new Error(`Connexion impossible : ${login.status} ${JSON.stringify(login.body)}`);
  if (login.body.state === 'mfa_required') {
    const verify = await agent
      .post('/api/v1/auth/mfa/verify')
      .send({ code: await fixtures.loginCode(user) });
    if (verify.status !== 204)
      throw new Error(`MFA refusé : ${verify.status} ${JSON.stringify(verify.body)}`);
  }
  return agent;
}

export function sessionCookie(res: { headers: Record<string, unknown> }): string {
  const cookies = res.headers['set-cookie'] as string[] | undefined;
  const cookie = cookies?.find((c) => c.startsWith('educore_session='));
  if (!cookie) throw new Error('Aucun cookie de session.');
  return cookie.split(';')[0] ?? '';
}

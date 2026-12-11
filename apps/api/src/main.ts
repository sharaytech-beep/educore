import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { config as loadDotenv } from 'dotenv';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { InvalidEnvironmentError, loadEnv } from './core/config/env';

async function main(): Promise<void> {
  // En développement, on lit le .env à la racine du monorepo. En production, les variables viennent du Secret Kubernetes.
  if (process.env.NODE_ENV !== 'production') {
    const rootEnv = resolve(__dirname, '../../../.env');
    if (existsSync(rootEnv)) loadDotenv({ path: rootEnv, quiet: true });
  }

  const env = loadEnv(process.env);
  const app = await NestFactory.create(AppModule.register(env), {
    bufferLogs: true,
    rawBody: true,
  });
  configureApp(app, env);
  // Plus long que le délai d'inactivité des proxys (Next, ingress) : sinon ils réutilisent une connexion
  // que l'API vient de fermer (« socket hang up »). headersTimeout doit rester au-dessus.
  const server = app.getHttpServer() as import('node:http').Server;
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  await app.listen(env.PORT, await listenHost());
}

/**
 * « :: » écoute en IPv6 et en IPv4 à la fois. Sous Windows, « localhost » se résout d'abord en ::1 :
 * une API limitée à 0.0.0.0 y fait perdre plusieurs secondes à chaque appel du serveur Next.
 * Repli sur 0.0.0.0 quand IPv6 est désactivé (certains pods Kubernetes).
 */
function listenHost(): Promise<string> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done('0.0.0.0'));
    probe.listen(0, '::', () => probe.close(() => done('::')));
  });
}

main().catch((error: unknown) => {
  if (error instanceof InvalidEnvironmentError) {
    console.error(error.message);
  } else {
    console.error('Échec du démarrage de l’API :', error);
  }
  process.exit(1);
});

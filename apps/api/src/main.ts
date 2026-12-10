import 'reflect-metadata';
import { existsSync } from 'node:fs';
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
  const app = await NestFactory.create(AppModule.register(env), { bufferLogs: true });
  configureApp(app, env);
  await app.listen(env.PORT, '0.0.0.0');
}

main().catch((error: unknown) => {
  if (error instanceof InvalidEnvironmentError) {
    console.error(error.message);
  } else {
    console.error('Échec du démarrage de l’API :', error);
  }
  process.exit(1);
});

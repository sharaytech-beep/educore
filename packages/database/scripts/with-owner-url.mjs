/**
 * Lance une commande avec DATABASE_URL = l'adresse du compte PROPRIÉTAIRE des tables (educore_owner).
 * Les migrations et le seed ont besoin de ce compte ; l'API utilise educore_app, soumis à la RLS.
 *
 *   node scripts/with-owner-url.mjs [--test] <commande…>
 *
 * Variables lues (dans l'environnement ou le .env à la racine du monorepo) :
 *   DATABASE_URL_MIGRATIONS, ou DATABASE_URL_TEST_MIGRATIONS avec --test.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const rootEnv = resolve(import.meta.dirname, '../../../.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const args = process.argv.slice(2);
const test = args[0] === '--test';
const command = test ? args.slice(1) : args;
const variable = test ? 'DATABASE_URL_TEST_MIGRATIONS' : 'DATABASE_URL_MIGRATIONS';
const url = process.env[variable];

if (!url) {
  console.error(`${variable} n'est pas défini (voir .env.example).`);
  process.exit(1);
}
if (command.length === 0) {
  console.error('Usage : node scripts/with-owner-url.mjs [--test] <commande…>');
  process.exit(1);
}

const result = spawnSync(command[0], command.slice(1), {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, DATABASE_URL: url },
});
process.exit(result.status ?? 1);

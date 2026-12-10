#!/usr/bin/env bash
# Crée la base « educore » et ses DEUX comptes PostgreSQL, en passant par l'API Sharay Immo (namespace immosharay),
# qui sait déjà se connecter au PostgreSQL du serveur (même méthode que Sharay Espoir) :
#   educore_owner : propriétaire de la base et du schéma ; utilisé SEULEMENT pour appliquer les migrations ;
#   educore_app   : utilisé par l'API ; ni propriétaire des tables ni BYPASSRLS, donc soumis à la Row Level Security.
# Aucun mot de passe n'est tapé ni affiché : ils sont générés ici, transmis par l'entrée standard,
# puis rangés directement dans le Secret « educore-secrets » par creer-secrets.sh.
#
# Usage, sur le serveur :   bash /opt/educore/creer-base.sh
# Relançable : un compte ou une base qui existe déjà est conservé (seuls les mots de passe des comptes sont remplacés).
set -euo pipefail
cd "$(dirname "$0")"

[ -f creer-secrets.sh ] || { echo "✘ creer-secrets.sh doit être dans le même dossier." >&2; exit 1; }

PW_OWNER="$(openssl rand -base64 24 | tr -d '/+=')"
PW_APP="$(openssl rand -base64 24 | tr -d '/+=')"

printf '%s\n%s' "$PW_OWNER" "$PW_APP" | kubectl exec -i -n immosharay deployment/immo-backend -- node -e "
const { PrismaClient } = require('@prisma/client');
const [pwOwner, pwApp] = require('fs').readFileSync(0, 'utf8').split('\n').map((s) => s.trim());
for (const pw of [pwOwner, pwApp]) {
  if (!/^[A-Za-z0-9]{12,}\$/.test(pw || '')) { console.log('Erreur: mot de passe genere invalide'); process.exit(1); }
}
const admin = new PrismaClient();
const urlAdminEducore = new URL(process.env.DATABASE_URL);
urlAdminEducore.pathname = '/educore';
const urlOwner = new URL(urlAdminEducore.toString());
urlOwner.username = 'educore_owner';
urlOwner.password = pwOwner;

async function compte(nom, pw, options) {
  const existe = await admin.\$queryRawUnsafe(\"SELECT 1 FROM pg_roles WHERE rolname = '\" + nom + \"'\");
  if (existe.length) {
    await admin.\$executeRawUnsafe('ALTER ROLE ' + nom + ' WITH LOGIN ' + options + \" PASSWORD '\" + pw + \"'\");
    console.log('Compte ' + nom + ' existant : mot de passe remplace');
  } else {
    await admin.\$executeRawUnsafe('CREATE ROLE ' + nom + ' LOGIN ' + options + \" PASSWORD '\" + pw + \"'\");
    console.log('Compte ' + nom + ' cree');
  }
}

(async () => {
  const [moi] = await admin.\$queryRawUnsafe('SELECT current_user AS nom, rolsuper AS super FROM pg_roles WHERE rolname = current_user');
  console.log('Connecte en tant que ' + moi.nom + (moi.super ? ' (superutilisateur)' : ''));

  await compte('educore_owner', pwOwner, 'NOSUPERUSER NOCREATEDB NOCREATEROLE');
  await compte('educore_app', pwApp, 'NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS');

  const base = await admin.\$queryRawUnsafe(\"SELECT 1 FROM pg_database WHERE datname = 'educore'\");
  if (base.length) {
    console.log('Base educore existante : conservee');
  } else {
    try {
      await admin.\$executeRawUnsafe('CREATE DATABASE educore OWNER educore_owner');
      console.log('Base educore creee (proprietaire : educore_owner)');
    } catch (e) {
      await admin.\$executeRawUnsafe('CREATE DATABASE educore');
      console.log('Base educore creee (proprietaire : ' + moi.nom + ', droits donnes ci-dessous)');
    }
  }
  await admin.\$executeRawUnsafe('GRANT ALL PRIVILEGES ON DATABASE educore TO educore_owner');
  await admin.\$executeRawUnsafe('GRANT CONNECT ON DATABASE educore TO educore_app');

  // Dans la base educore : le schéma public appartient au propriétaire ; le compte applicatif peut seulement l'utiliser.
  const adminEducore = new PrismaClient({ datasources: { db: { url: urlAdminEducore.toString() } } });
  try {
    await adminEducore.\$executeRawUnsafe('REVOKE ALL ON SCHEMA public FROM PUBLIC');
    try { await adminEducore.\$executeRawUnsafe('ALTER SCHEMA public OWNER TO educore_owner'); }
    catch (e) { await adminEducore.\$executeRawUnsafe('GRANT ALL ON SCHEMA public TO educore_owner'); }
    await adminEducore.\$executeRawUnsafe('GRANT USAGE ON SCHEMA public TO educore_app');
  } finally { await adminEducore.\$disconnect(); }

  // Droits par défaut : toute table créée par les migrations (compte propriétaire) sera lisible et modifiable par l'application,
  // mais l'application n'en sera jamais propriétaire (la RLS s'applique donc toujours à elle).
  const owner = new PrismaClient({ datasources: { db: { url: urlOwner.toString() } } });
  try {
    await owner.\$executeRawUnsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO educore_app');
    await owner.\$executeRawUnsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO educore_app');
    await owner.\$executeRawUnsafe('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO educore_app');
  } finally { await owner.\$disconnect(); }
  console.log('Droits accordes : educore_owner proprietaire, educore_app utilisateur (soumis a la RLS)');
})().catch((e) => { console.log('Erreur: ' + e.message); process.exitCode = 1; }).finally(() => admin.\$disconnect());
"

echo "--- Enregistrement du Secret educore-secrets"
DB_HOTE="${DB_HOTE:-194.35.12.54}" DB_PORT="${DB_PORT:-5432}" DB_NOM=educore \
  DB_COMPTE_OWNER=educore_owner DB_MDP_OWNER="$PW_OWNER" \
  DB_COMPTE_APP=educore_app DB_MDP_APP="$PW_APP" \
  bash ./creer-secrets.sh
unset PW_OWNER PW_APP

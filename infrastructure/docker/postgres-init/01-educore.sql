-- Bases et comptes PostgreSQL de DÉVELOPPEMENT (mots de passe de dev uniquement, jamais en production).
-- Exécuté automatiquement par docker compose au premier démarrage du conteneur postgres,
-- ou à la main sur un PostgreSQL local : psql -U postgres -f infrastructure/docker/postgres-init/01-educore.sql
--
-- Deux comptes (DECISIONS D-06, risque R-02) :
--   educore_owner : propriétaire des tables, exécute les migrations et le seed ;
--   educore_app   : utilisé par l'API, NE possède PAS les tables et n'a pas BYPASSRLS : la RLS s'applique à lui.
-- En production, le script infrastructure/k8s/creer-base.sh fait la même chose avec des mots de passe générés.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'educore_owner') THEN
    -- CREATEDB : prisma migrate dev crée une base fantôme (« shadow database ») pour comparer les schémas.
    CREATE ROLE educore_owner LOGIN CREATEDB PASSWORD 'educore_owner_dev';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'educore_app') THEN
    CREATE ROLE educore_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'educore_app_dev';
  END IF;
END
$$;

SELECT 'CREATE DATABASE educore OWNER educore_owner'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'educore')\gexec
SELECT 'CREATE DATABASE educore_test OWNER educore_owner'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'educore_test')\gexec

\connect educore
ALTER SCHEMA public OWNER TO educore_owner;
GRANT USAGE ON SCHEMA public TO educore_app;
ALTER DEFAULT PRIVILEGES FOR ROLE educore_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO educore_app;
ALTER DEFAULT PRIVILEGES FOR ROLE educore_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO educore_app;

\connect educore_test
ALTER SCHEMA public OWNER TO educore_owner;
GRANT USAGE ON SCHEMA public TO educore_app;
ALTER DEFAULT PRIVILEGES FOR ROLE educore_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO educore_app;
ALTER DEFAULT PRIVILEGES FOR ROLE educore_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO educore_app;

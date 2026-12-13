-- Annonces du bandeau du site public (D-92) : gérées dans EDUCORE, lues sans session par le site.

CREATE TABLE "site_announcements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "href" TEXT,
    "starts_on" DATE,
    "ends_on" DATE,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "site_announcements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "site_announcements_text_check" CHECK (length(btrim("text")) BETWEEN 1 AND 160),
    CONSTRAINT "site_announcements_period_check" CHECK ("ends_on" IS NULL OR "starts_on" IS NULL OR "ends_on" >= "starts_on")
);

CREATE INDEX "site_announcements_institution_id_position_idx" ON "site_announcements"("institution_id", "position");

ALTER TABLE "site_announcements" ADD CONSTRAINT "site_announcements_institution_id_fkey"
  FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Isolation des établissements ────────────────────────────────────────────
ALTER TABLE "site_announcements" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "site_announcements"
  USING (institution_id = educore_current_institution())
  WITH CHECK (institution_id = educore_current_institution());

-- ─── Permission accordée aux rôles par défaut existants ──────────────────────
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('communication.site.manage', 'communication', NULL)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('communication.site.manage', 'institution_admin', 'full'),
          ('communication.site.manage', 'registrar', 'full')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

-- ─── Reprise des annonces jusqu'ici écrites dans le code du site (établissement « iup-sante ») ─
INSERT INTO "site_announcements" ("institution_id", "text", "href", "position", "updated_at")
SELECT i."id", a."text", a."href", a."position", CURRENT_TIMESTAMP
  FROM "institutions" i
  CROSS JOIN (VALUES
    ('Rentrée académique 2026 - 2027 : lundi 05 octobre 2026', '/admission', 10),
    ('Demande d’admission en ligne : déposez votre dossier', '/admission', 20),
    ('Campus Dakar : +221 33 820 10 96 · +221 78 474 60 60', 'tel:+221338201096', 30),
    ('Campus Thiès : +221 78 768 18 18 · +221 33 999 16 13', 'tel:+221787681818', 40),
    ('Bibliothèque numérique : ouvrages et ressources en santé', '/bibliotheque-numerique', 50)
  ) AS a("text", "href", "position")
 WHERE i."slug" = 'iup-sante' AND i."deleted_at" IS NULL;

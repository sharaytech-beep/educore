-- Module 22 (première partie) : bibliothèque numérique (fichiers, vidéos, liens), avec accès par formation.
CREATE TABLE "library_resources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "kind" TEXT NOT NULL,
    "file_id" UUID,
    "file_name" TEXT,
    "url" TEXT,
    "cover_file_id" UUID,
    "program_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "deleted_by_id" UUID,

    CONSTRAINT "library_resources_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "library_resources_institution_id_category_idx" ON "library_resources"("institution_id", "category");
CREATE INDEX "library_resources_institution_id_created_at_idx" ON "library_resources"("institution_id", "created_at" DESC);

ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_cover_file_id_fkey" FOREIGN KEY ("cover_file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Contraintes ─────────────────────────────────────────────────────────────
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_title_check"
  CHECK (length(btrim("title")) > 0);
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_kind_check"
  CHECK (("kind" = 'file' AND "file_id" IS NOT NULL AND "url" IS NULL)
      OR ("kind" IN ('video', 'link') AND "url" IS NOT NULL AND "file_id" IS NULL));
ALTER TABLE "library_resources" ADD CONSTRAINT "library_resources_deleted_check"
  CHECK (("deleted_at" IS NULL) = ("deleted_by_id" IS NULL));

-- ─── Isolation des établissements ────────────────────────────────────────────
ALTER TABLE "library_resources" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "library_resources"
  USING (institution_id = educore_current_institution())
  WITH CHECK (institution_id = educore_current_institution());

-- ─── Permissions de la bibliothèque accordées aux rôles par défaut existants ─
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('library.catalog.manage', 'library', NULL),
       ('library.resource.read', 'library', NULL)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('library.catalog.manage', 'institution_admin', 'full'),
          ('library.catalog.manage', 'academic_director', 'full'),
          ('library.catalog.manage', 'teacher', 'policy'),
          ('library.resource.read', 'institution_admin', 'full'),
          ('library.resource.read', 'academic_director', 'full'),
          ('library.resource.read', 'registrar', 'full'),
          ('library.resource.read', 'teacher', 'full'),
          ('library.resource.read', 'student', 'policy')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

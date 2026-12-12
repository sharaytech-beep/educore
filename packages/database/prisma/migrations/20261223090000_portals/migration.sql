-- CreateTable
CREATE TABLE "portal_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "adult_privacy" BOOLEAN NOT NULL DEFAULT true,
    "majority_age" INTEGER NOT NULL DEFAULT 18,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "portal_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_materials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "subject_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "file_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),
    "deleted_by_id" UUID,

    CONSTRAINT "course_materials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portal_settings_institution_id_key" ON "portal_settings"("institution_id");

-- CreateIndex
CREATE INDEX "course_materials_institution_id_class_id_created_at_idx" ON "course_materials"("institution_id", "class_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "portal_settings" ADD CONSTRAINT "portal_settings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes ─────────────────────────────────────────────────────────────
ALTER TABLE "portal_settings" ADD CONSTRAINT "portal_settings_majority_age_check"
  CHECK ("majority_age" BETWEEN 15 AND 25);
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_title_check"
  CHECK (length(btrim("title")) > 0);
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_deleted_check"
  CHECK (("deleted_at" IS NULL) = ("deleted_by_id" IS NULL));
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_file_id_fkey"
  FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Isolation des établissements ────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['portal_settings', 'course_materials'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

-- ─── Permissions des supports de cours accordées aux rôles par défaut existants ─
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('academics.material.read', 'academics', 'supports de cours'),
       ('academics.material.publish', 'academics', NULL)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('academics.material.read', 'institution_admin', 'full'),
          ('academics.material.read', 'academic_director', 'full'),
          ('academics.material.read', 'teacher', 'policy'),
          ('academics.material.read', 'student', 'policy'),
          ('academics.material.publish', 'institution_admin', 'full'),
          ('academics.material.publish', 'academic_director', 'full'),
          ('academics.material.publish', 'teacher', 'policy')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

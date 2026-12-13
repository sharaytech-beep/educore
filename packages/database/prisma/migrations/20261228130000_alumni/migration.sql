-- Module 23c : anciens étudiants (diplômés, profil professionnel volontaire, offres, statistiques), D-95.

-- CreateEnum
CREATE TYPE "AlumniSource" AS ENUM ('deliberation', 'manual', 'import');

-- CreateEnum
CREATE TYPE "AlumniSituation" AS ENUM ('employed', 'self_employed', 'job_seeking', 'further_studies', 'other');

-- CreateEnum
CREATE TYPE "AlumniOfferKind" AS ENUM ('job', 'internship');

-- CreateEnum
CREATE TYPE "AlumniOfferStatus" AS ENUM ('draft', 'published', 'closed');

-- CreateTable
CREATE TABLE "alumni_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID,
    "user_id" UUID,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "matricule" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "program_id" UUID,
    "program_name" TEXT NOT NULL,
    "graduation_year" INTEGER NOT NULL,
    "mention" TEXT,
    "source" "AlumniSource" NOT NULL,
    "deliberation_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "alumni_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consented_at" TIMESTAMPTZ(3),
    "situation" "AlumniSituation",
    "employer" TEXT,
    "job_title" TEXT,
    "sector" TEXT,
    "city" TEXT,
    "country" TEXT,
    "linkedin_url" TEXT,
    "bio" TEXT,
    "directory_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "offers_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "alumni_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alumni_job_offers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "kind" "AlumniOfferKind" NOT NULL,
    "status" "AlumniOfferStatus" NOT NULL DEFAULT 'draft',
    "title" TEXT NOT NULL,
    "organization" TEXT NOT NULL,
    "location" TEXT,
    "description" TEXT NOT NULL,
    "program_id" UUID,
    "contact_email" TEXT,
    "apply_url" TEXT,
    "closes_on" DATE,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "alumni_job_offers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "alumni_records_institution_id_idx" ON "alumni_records"("institution_id");

-- CreateIndex
CREATE INDEX "alumni_records_institution_id_graduation_year_idx" ON "alumni_records"("institution_id", "graduation_year");

-- CreateIndex
CREATE INDEX "alumni_records_user_id_idx" ON "alumni_records"("user_id");

-- CreateIndex
CREATE INDEX "alumni_records_student_id_idx" ON "alumni_records"("student_id");

-- CreateIndex
CREATE INDEX "alumni_profiles_institution_id_idx" ON "alumni_profiles"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "alumni_profiles_institution_id_user_id_key" ON "alumni_profiles"("institution_id", "user_id");

-- CreateIndex
CREATE INDEX "alumni_job_offers_institution_id_status_idx" ON "alumni_job_offers"("institution_id", "status");

-- AddForeignKey
ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_records" ADD CONSTRAINT "alumni_records_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_profiles" ADD CONSTRAINT "alumni_profiles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_profiles" ADD CONSTRAINT "alumni_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_job_offers" ADD CONSTRAINT "alumni_job_offers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alumni_job_offers" ADD CONSTRAINT "alumni_job_offers_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Contraintes ─────────────────────────────────────────────────────────────
-- Un étudiant n'a qu'un diplôme par formation.
CREATE UNIQUE INDEX "alumni_records_student_program_key"
  ON "alumni_records" ("institution_id", "student_id", "program_id")
  WHERE "student_id" IS NOT NULL AND "program_id" IS NOT NULL AND "deleted_at" IS NULL;

ALTER TABLE "alumni_records"
  ADD CONSTRAINT "alumni_records_year_check" CHECK ("graduation_year" BETWEEN 1950 AND 2200);

-- Sans consentement, aucune donnée professionnelle ni aucun choix d'annuaire ou d'offres (loi 2008-12).
ALTER TABLE "alumni_profiles"
  ADD CONSTRAINT "alumni_profiles_consent_check" CHECK (
    "consented_at" IS NOT NULL OR (
      "situation" IS NULL AND "employer" IS NULL AND "job_title" IS NULL AND "sector" IS NULL
      AND "city" IS NULL AND "country" IS NULL AND "linkedin_url" IS NULL AND "bio" IS NULL
      AND NOT "directory_opt_in" AND NOT "offers_opt_in"
    )
  );

-- Un brouillon n'a pas de date de publication ; une offre publiée ou close en a une.
ALTER TABLE "alumni_job_offers"
  ADD CONSTRAINT "alumni_job_offers_published_check" CHECK (("status" = 'draft') = ("published_at" IS NULL));

-- ─── Isolation des établissements ────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['alumni_records', 'alumni_profiles', 'alumni_job_offers']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
                   'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END $$;

-- ─── Permissions ─────────────────────────────────────────────────────────────
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('alumni.graduate.manage', 'alumni', NULL),
       ('alumni.offer.manage', 'alumni', NULL),
       ('alumni.stats.read', 'alumni', NULL),
       ('alumni.profile.update_self', 'alumni', NULL),
       ('alumni.directory.read', 'alumni', NULL)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('alumni.graduate.manage', 'institution_admin', 'full'),
          ('alumni.graduate.manage', 'registrar', 'full'),
          ('alumni.offer.manage', 'institution_admin', 'full'),
          ('alumni.offer.manage', 'academic_director', 'full'),
          ('alumni.offer.manage', 'registrar', 'full'),
          ('alumni.stats.read', 'institution_admin', 'full'),
          ('alumni.stats.read', 'academic_director', 'full'),
          ('alumni.profile.update_self', 'student', 'policy'),
          ('alumni.directory.read', 'institution_admin', 'full'),
          ('alumni.directory.read', 'academic_director', 'full'),
          ('alumni.directory.read', 'student', 'policy')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

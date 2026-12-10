-- CreateEnum
CREATE TYPE "RoomType" AS ENUM ('amphitheater', 'classroom', 'lab', 'computer_lab', 'workshop', 'meeting_room', 'other');

-- CreateEnum
CREATE TYPE "AcademicYearStatus" AS ENUM ('preparation', 'open', 'closed');

-- CreateEnum
CREATE TYPE "AcademicPeriodType" AS ENUM ('semester', 'trimester', 'enrollment', 'exams', 'holidays', 'other');

-- CreateEnum
CREATE TYPE "NumberingReset" AS ENUM ('never', 'yearly', 'academic_year');

-- AlterTable
ALTER TABLE "institutions" ADD COLUMN     "acronym" TEXT,
ADD COLUMN     "address_line" TEXT,
ADD COLUMN     "approval_ref" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "country" CHAR(2) NOT NULL DEFAULT 'SN',
ADD COLUMN     "email" TEXT,
ADD COLUMN     "legal_status" TEXT,
ADD COLUMN     "logo_file_id" UUID,
ADD COLUMN     "ninea" TEXT,
ADD COLUMN     "official_name" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "rccm" TEXT,
ADD COLUMN     "updated_by_id" UUID,
ADD COLUMN     "website" TEXT;

-- AlterTable
ALTER TABLE "user_sessions" ADD COLUMN     "active_academic_year_id" UUID;

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "encrypted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institution_signatories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "signature_file_id" UUID,
    "stamp_file_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "institution_signatories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campuses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address_line" TEXT,
    "city" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "manager_name" TEXT,
    "is_main" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "campuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "head_name" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "building" TEXT,
    "name" TEXT NOT NULL,
    "type" "RoomType" NOT NULL DEFAULT 'classroom',
    "capacity" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "AcademicYearStatus" NOT NULL DEFAULT 'preparation',
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "closed_at" TIMESTAMPTZ(3),
    "closed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_periods" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AcademicPeriodType" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "academic_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "numbering_sequences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "prefix" TEXT NOT NULL DEFAULT '',
    "format" TEXT NOT NULL DEFAULT '{PREFIX}{YYYY}-{SEQ:5}',
    "reset" "NumberingReset" NOT NULL DEFAULT 'yearly',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "numbering_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "numbering_counters" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "sequence_id" UUID NOT NULL,
    "period_key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "numbering_counters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "files_storage_key_key" ON "files"("storage_key");

-- CreateIndex
CREATE INDEX "files_institution_id_idx" ON "files"("institution_id");

-- CreateIndex
CREATE INDEX "institution_signatories_institution_id_idx" ON "institution_signatories"("institution_id");

-- CreateIndex
CREATE INDEX "campuses_institution_id_idx" ON "campuses"("institution_id");

-- CreateIndex
CREATE INDEX "departments_institution_id_idx" ON "departments"("institution_id");

-- CreateIndex
CREATE INDEX "departments_campus_id_idx" ON "departments"("campus_id");

-- CreateIndex
CREATE INDEX "rooms_institution_id_idx" ON "rooms"("institution_id");

-- CreateIndex
CREATE INDEX "rooms_campus_id_idx" ON "rooms"("campus_id");

-- CreateIndex
CREATE INDEX "academic_years_institution_id_idx" ON "academic_years"("institution_id");

-- CreateIndex
CREATE INDEX "academic_periods_institution_id_idx" ON "academic_periods"("institution_id");

-- CreateIndex
CREATE INDEX "academic_periods_academic_year_id_idx" ON "academic_periods"("academic_year_id");

-- CreateIndex
CREATE INDEX "numbering_sequences_institution_id_idx" ON "numbering_sequences"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "numbering_sequences_institution_id_type_key" ON "numbering_sequences"("institution_id", "type");

-- CreateIndex
CREATE INDEX "numbering_counters_institution_id_idx" ON "numbering_counters"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "numbering_counters_sequence_id_period_key_key" ON "numbering_counters"("sequence_id", "period_key");

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "institution_signatories" ADD CONSTRAINT "institution_signatories_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campuses" ADD CONSTRAINT "campuses_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numbering_sequences" ADD CONSTRAINT "numbering_sequences_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numbering_counters" ADD CONSTRAINT "numbering_counters_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "numbering_counters" ADD CONSTRAINT "numbering_counters_sequence_id_fkey" FOREIGN KEY ("sequence_id") REFERENCES "numbering_sequences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════════════
-- Ajouts manuels (module 02) : contraintes métier garanties par la base, et isolation des établissements (RLS).
-- Voir docs/modules/02-etablissement.md.
-- ═══════════════════════════════════════════════════════════════════════════════

-- btree_gist : permet de combiner « = » (établissement) et « && » (chevauchement de dates) dans une contrainte
-- d'exclusion. Extension « trusted » : le propriétaire de la base peut l'installer.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Années académiques : fin après début, pas de chevauchement dans un établissement, une seule année courante.
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_dates_check" CHECK ("end_date" > "start_date");
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_no_overlap"
  EXCLUDE USING gist ("institution_id" WITH =, daterange("start_date", "end_date", '[]') WITH &&)
  WHERE ("deleted_at" IS NULL);
CREATE UNIQUE INDEX "academic_years_one_current" ON "academic_years" ("institution_id")
  WHERE "is_current" AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX "academic_years_name_unique" ON "academic_years" ("institution_id", lower("name"))
  WHERE "deleted_at" IS NULL;
-- Une année clôturée n'est jamais l'année courante.
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_closed_not_current"
  CHECK (NOT ("is_current" AND "status" = 'closed'));

-- Périodes : fin après ou égale au début ; deux périodes du même type ne se chevauchent pas dans une année.
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_no_overlap"
  EXCLUDE USING gist ("academic_year_id" WITH =, "type" WITH =, daterange("start_date", "end_date", '[]') WITH &&)
  WHERE ("deleted_at" IS NULL);

-- Codes et noms uniques parmi les éléments non supprimés (insensibles à la casse).
CREATE UNIQUE INDEX "campuses_code_unique" ON "campuses" ("institution_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "departments_code_unique" ON "departments" ("institution_id", lower("code"))
  WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "rooms_name_unique" ON "rooms" ("campus_id", lower(coalesce("building", '')), lower("name"))
  WHERE "deleted_at" IS NULL;
-- Un seul campus principal par établissement.
CREATE UNIQUE INDEX "campuses_one_main" ON "campuses" ("institution_id") WHERE "is_main" AND "deleted_at" IS NULL;

ALTER TABLE "rooms" ADD CONSTRAINT "rooms_capacity_check" CHECK ("capacity" > 0 AND "capacity" <= 10000);
ALTER TABLE "files" ADD CONSTRAINT "files_size_check" CHECK ("size_bytes" > 0);
ALTER TABLE "numbering_counters" ADD CONSTRAINT "numbering_counters_value_check" CHECK ("value" >= 0);
ALTER TABLE "numbering_sequences" ADD CONSTRAINT "numbering_sequences_format_check"
  CHECK (position('{SEQ' in "format") > 0);

-- Tables d'un établissement : même politique que le module 01.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['files', 'institution_signatories', 'campuses', 'departments', 'rooms',
                           'academic_years', 'academic_periods', 'numbering_sequences', 'numbering_counters']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

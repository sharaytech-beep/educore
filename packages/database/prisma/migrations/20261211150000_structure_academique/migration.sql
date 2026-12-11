-- CreateEnum
CREATE TYPE "DegreeSystem" AS ENUM ('lmd', 'classic', 'modular');

-- CreateEnum
CREATE TYPE "PeriodKind" AS ENUM ('semester', 'trimester', 'year', 'module');

-- CreateEnum
CREATE TYPE "ProgramType" AS ENUM ('university', 'professional', 'continuing', 'degree', 'certification', 'short', 'work_study');

-- CreateEnum
CREATE TYPE "CourseType" AS ENUM ('lecture', 'tutorial', 'practical', 'internship', 'project', 'seminar');

-- CreateEnum
CREATE TYPE "GradingRuleScope" AS ENUM ('institution', 'degree', 'program');

-- CreateTable
CREATE TABLE "degrees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cycle" TEXT,
    "system" "DegreeSystem" NOT NULL,
    "period_kind" "PeriodKind" NOT NULL DEFAULT 'semester',
    "periods_per_level" INTEGER NOT NULL DEFAULT 2,
    "description" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "degrees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "degree_id" UUID NOT NULL,
    "department_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "ProgramType" NOT NULL,
    "description" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "specializations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "specializations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "levels" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "course_types" "CourseType"[],
    "default_hours" INTEGER,
    "default_coefficient" DECIMAL(5,2),
    "default_credits" INTEGER,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curricula" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "specialization_id" UUID,
    "copied_from_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "curricula_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_units" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "curriculum_id" UUID NOT NULL,
    "level_id" UUID NOT NULL,
    "period_index" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "coefficient" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "teaching_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curriculum_subjects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "curriculum_id" UUID NOT NULL,
    "teaching_unit_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "coefficient" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "credits" INTEGER NOT NULL DEFAULT 0,
    "lecture_hours" INTEGER NOT NULL DEFAULT 0,
    "tutorial_hours" INTEGER NOT NULL DEFAULT 0,
    "practical_hours" INTEGER NOT NULL DEFAULT 0,
    "other_hours" INTEGER NOT NULL DEFAULT 0,
    "course_types" "CourseType"[],
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "curriculum_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "level_id" UUID NOT NULL,
    "specialization_id" UUID,
    "campus_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grading_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "scope" "GradingRuleScope" NOT NULL,
    "degree_id" UUID,
    "program_id" UUID,
    "academic_year_id" UUID,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "change_note" TEXT,
    "superseded_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "grading_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "degrees_institution_id_idx" ON "degrees"("institution_id");

-- CreateIndex
CREATE INDEX "programs_institution_id_idx" ON "programs"("institution_id");

-- CreateIndex
CREATE INDEX "programs_degree_id_idx" ON "programs"("degree_id");

-- CreateIndex
CREATE INDEX "specializations_institution_id_idx" ON "specializations"("institution_id");

-- CreateIndex
CREATE INDEX "specializations_program_id_idx" ON "specializations"("program_id");

-- CreateIndex
CREATE INDEX "levels_institution_id_idx" ON "levels"("institution_id");

-- CreateIndex
CREATE INDEX "levels_program_id_idx" ON "levels"("program_id");

-- CreateIndex
CREATE INDEX "subjects_institution_id_idx" ON "subjects"("institution_id");

-- CreateIndex
CREATE INDEX "curricula_institution_id_idx" ON "curricula"("institution_id");

-- CreateIndex
CREATE INDEX "curricula_program_id_academic_year_id_idx" ON "curricula"("program_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "teaching_units_institution_id_idx" ON "teaching_units"("institution_id");

-- CreateIndex
CREATE INDEX "teaching_units_curriculum_id_idx" ON "teaching_units"("curriculum_id");

-- CreateIndex
CREATE INDEX "curriculum_subjects_institution_id_idx" ON "curriculum_subjects"("institution_id");

-- CreateIndex
CREATE INDEX "curriculum_subjects_curriculum_id_idx" ON "curriculum_subjects"("curriculum_id");

-- CreateIndex
CREATE INDEX "curriculum_subjects_teaching_unit_id_idx" ON "curriculum_subjects"("teaching_unit_id");

-- CreateIndex
CREATE INDEX "classes_institution_id_idx" ON "classes"("institution_id");

-- CreateIndex
CREATE INDEX "classes_academic_year_id_idx" ON "classes"("academic_year_id");

-- CreateIndex
CREATE INDEX "classes_program_id_level_id_idx" ON "classes"("program_id", "level_id");

-- CreateIndex
CREATE INDEX "grading_rules_institution_id_idx" ON "grading_rules"("institution_id");

-- AddForeignKey
ALTER TABLE "degrees" ADD CONSTRAINT "degrees_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_degree_id_fkey" FOREIGN KEY ("degree_id") REFERENCES "degrees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "specializations" ADD CONSTRAINT "specializations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "specializations" ADD CONSTRAINT "specializations_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "levels" ADD CONSTRAINT "levels_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "levels" ADD CONSTRAINT "levels_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curricula" ADD CONSTRAINT "curricula_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curricula" ADD CONSTRAINT "curricula_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curricula" ADD CONSTRAINT "curricula_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curricula" ADD CONSTRAINT "curricula_specialization_id_fkey" FOREIGN KEY ("specialization_id") REFERENCES "specializations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curricula" ADD CONSTRAINT "curricula_copied_from_id_fkey" FOREIGN KEY ("copied_from_id") REFERENCES "curricula"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_units" ADD CONSTRAINT "teaching_units_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_units" ADD CONSTRAINT "teaching_units_curriculum_id_fkey" FOREIGN KEY ("curriculum_id") REFERENCES "curricula"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_units" ADD CONSTRAINT "teaching_units_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_subjects" ADD CONSTRAINT "curriculum_subjects_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_subjects" ADD CONSTRAINT "curriculum_subjects_curriculum_id_fkey" FOREIGN KEY ("curriculum_id") REFERENCES "curricula"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_subjects" ADD CONSTRAINT "curriculum_subjects_teaching_unit_id_fkey" FOREIGN KEY ("teaching_unit_id") REFERENCES "teaching_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curriculum_subjects" ADD CONSTRAINT "curriculum_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_specialization_id_fkey" FOREIGN KEY ("specialization_id") REFERENCES "specializations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_degree_id_fkey" FOREIGN KEY ("degree_id") REFERENCES "degrees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Unicités (hors lignes supprimées), sans tenir compte des majuscules ───
CREATE UNIQUE INDEX "degrees_code_unique" ON "degrees" ("institution_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "programs_code_unique" ON "programs" ("institution_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "specializations_code_unique" ON "specializations" ("program_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "levels_rank_unique" ON "levels" ("program_id", "rank") WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "levels_code_unique" ON "levels" ("program_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "subjects_code_unique" ON "subjects" ("institution_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "curricula_year_unique" ON "curricula"
  ("program_id", "academic_year_id", COALESCE("specialization_id", '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "teaching_units_code_unique" ON "teaching_units" ("curriculum_id", lower("code")) WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "curriculum_subjects_unique" ON "curriculum_subjects" ("teaching_unit_id", "subject_id") WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "classes_code_unique" ON "classes" ("academic_year_id", lower("code")) WHERE "deleted_at" IS NULL;
-- Une seule version en vigueur par portée ; numéros de version uniques par portée.
CREATE UNIQUE INDEX "grading_rules_current_unique" ON "grading_rules" (
  "institution_id", "scope",
  COALESCE("degree_id", '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE("program_id", '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE("academic_year_id", '00000000-0000-0000-0000-000000000000'::uuid)
) WHERE "superseded_at" IS NULL;
CREATE UNIQUE INDEX "grading_rules_version_unique" ON "grading_rules" (
  "institution_id", "scope",
  COALESCE("degree_id", '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE("program_id", '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE("academic_year_id", '00000000-0000-0000-0000-000000000000'::uuid),
  "version"
);

-- ─── Contrôles ───
ALTER TABLE "degrees" ADD CONSTRAINT "degrees_periods_per_level" CHECK ("periods_per_level" BETWEEN 1 AND 12);
ALTER TABLE "levels" ADD CONSTRAINT "levels_rank_positive" CHECK ("rank" BETWEEN 1 AND 20);
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_defaults_valid" CHECK (
  ("default_hours" IS NULL OR "default_hours" >= 0) AND
  ("default_coefficient" IS NULL OR "default_coefficient" > 0) AND
  ("default_credits" IS NULL OR "default_credits" >= 0));
ALTER TABLE "teaching_units" ADD CONSTRAINT "teaching_units_values_valid" CHECK (
  "period_index" >= 1 AND "credits" >= 0 AND "coefficient" > 0);
ALTER TABLE "curriculum_subjects" ADD CONSTRAINT "curriculum_subjects_values_valid" CHECK (
  "coefficient" > 0 AND "credits" >= 0 AND "lecture_hours" >= 0 AND "tutorial_hours" >= 0
  AND "practical_hours" >= 0 AND "other_hours" >= 0);
ALTER TABLE "classes" ADD CONSTRAINT "classes_capacity_positive" CHECK ("capacity" IS NULL OR "capacity" > 0);
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_scope_consistent" CHECK (
  ("scope" = 'institution' AND "degree_id" IS NULL AND "program_id" IS NULL) OR
  ("scope" = 'degree' AND "degree_id" IS NOT NULL AND "program_id" IS NULL) OR
  ("scope" = 'program' AND "program_id" IS NOT NULL AND "degree_id" IS NULL));
ALTER TABLE "grading_rules" ADD CONSTRAINT "grading_rules_version_positive" CHECK ("version" >= 1);

-- Une version de règle ne change jamais : seule sa clôture (superseded_at, une fois) est permise.
CREATE FUNCTION educore_grading_rule_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.config IS DISTINCT FROM OLD.config OR NEW.version <> OLD.version OR NEW.scope <> OLD.scope
     OR NEW.degree_id IS DISTINCT FROM OLD.degree_id OR NEW.program_id IS DISTINCT FROM OLD.program_id
     OR NEW.academic_year_id IS DISTINCT FROM OLD.academic_year_id OR NEW.name <> OLD.name
     OR NEW.institution_id <> OLD.institution_id
     OR (OLD.superseded_at IS NOT NULL AND NEW.superseded_at IS DISTINCT FROM OLD.superseded_at) THEN
    RAISE EXCEPTION 'grading_rules_immutable: une version de règle de calcul ne se modifie pas';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER grading_rules_immutable BEFORE UPDATE ON "grading_rules"
  FOR EACH ROW EXECUTE FUNCTION educore_grading_rule_immutable();
CREATE FUNCTION educore_grading_rule_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'grading_rules_immutable: une version de règle de calcul ne se supprime pas';
END
$$;
CREATE TRIGGER grading_rules_no_delete BEFORE DELETE ON "grading_rules"
  FOR EACH ROW EXECUTE FUNCTION educore_grading_rule_no_delete();

-- ─── Isolation par établissement : même politique que les modules précédents ───
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['degrees', 'programs', 'specializations', 'levels', 'subjects', 'curricula',
                           'teaching_units', 'curriculum_subjects', 'classes', 'grading_rules']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

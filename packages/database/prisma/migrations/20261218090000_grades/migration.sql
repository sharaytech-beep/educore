-- CreateEnum
CREATE TYPE "GradeScaleKind" AS ENUM ('numeric', 'levels');

-- CreateEnum
CREATE TYPE "AssessmentType" AS ENUM ('homework', 'quiz', 'exam', 'practical', 'presentation', 'project', 'continuous', 'internship');

-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('draft', 'open', 'closed', 'validated');

-- CreateEnum
CREATE TYPE "GradeState" AS ENUM ('graded', 'absent', 'exempt');

-- CreateEnum
CREATE TYPE "GradeCorrectionStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "ExamSessionKind" AS ENUM ('normal', 'retake');

-- CreateEnum
CREATE TYPE "ExamSessionStatus" AS ENUM ('planned', 'closed');

-- CreateTable
CREATE TABLE "grade_scales" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "GradeScaleKind" NOT NULL,
    "max" DECIMAL(7,3),
    "is_percent" BOOLEAN NOT NULL DEFAULT false,
    "levels" JSONB,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "grade_scales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "academic_period_id" UUID,
    "class_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "exam_session_id" UUID,
    "title" TEXT NOT NULL,
    "type" "AssessmentType" NOT NULL,
    "component" TEXT NOT NULL,
    "grade_scale_id" UUID NOT NULL,
    "coefficient" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "date" DATE,
    "status" "AssessmentStatus" NOT NULL DEFAULT 'draft',
    "notes" TEXT,
    "opened_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "validated_at" TIMESTAMPTZ(3),
    "validated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grades" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "state" "GradeState" NOT NULL DEFAULT 'graded',
    "value" DECIMAL(7,3),
    "level_code" TEXT,
    "comment" TEXT,
    "locked_at" TIMESTAMPTZ(3),
    "entered_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grade_corrections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "grade_id" UUID NOT NULL,
    "old_state" "GradeState" NOT NULL,
    "old_value" DECIMAL(7,3),
    "old_level_code" TEXT,
    "new_state" "GradeState" NOT NULL,
    "new_value" DECIMAL(7,3),
    "new_level_code" TEXT,
    "reason" TEXT NOT NULL,
    "status" "GradeCorrectionStatus" NOT NULL DEFAULT 'pending',
    "requested_by_id" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_note" TEXT,

    CONSTRAINT "grade_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "academic_period_id" UUID,
    "name" TEXT NOT NULL,
    "kind" "ExamSessionKind" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "exclude_unpaid" BOOLEAN NOT NULL DEFAULT false,
    "status" "ExamSessionStatus" NOT NULL DEFAULT 'planned',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "exam_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_papers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "exam_session_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "room_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "exam_papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_supervisors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "exam_paper_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,

    CONSTRAINT "exam_supervisors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_candidates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "exam_session_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "excluded_at" TIMESTAMPTZ(3),
    "exclusion_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_averages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "components" JSONB NOT NULL,
    "average" DECIMAL(7,3),
    "status" TEXT NOT NULL,
    "grading_rule_id" UUID NOT NULL,
    "rule_version" INTEGER NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subject_averages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "grade_scales_institution_id_idx" ON "grade_scales"("institution_id");

-- CreateIndex
CREATE INDEX "assessments_institution_id_idx" ON "assessments"("institution_id");

-- CreateIndex
CREATE INDEX "assessments_class_id_subject_id_academic_year_id_idx" ON "assessments"("class_id", "subject_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "assessments_exam_session_id_idx" ON "assessments"("exam_session_id");

-- CreateIndex
CREATE INDEX "grades_institution_id_idx" ON "grades"("institution_id");

-- CreateIndex
CREATE INDEX "grades_student_id_idx" ON "grades"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "grades_assessment_id_student_id_key" ON "grades"("assessment_id", "student_id");

-- CreateIndex
CREATE INDEX "grade_corrections_institution_id_idx" ON "grade_corrections"("institution_id");

-- CreateIndex
CREATE INDEX "grade_corrections_grade_id_idx" ON "grade_corrections"("grade_id");

-- CreateIndex
CREATE INDEX "exam_sessions_institution_id_idx" ON "exam_sessions"("institution_id");

-- CreateIndex
CREATE INDEX "exam_sessions_academic_year_id_idx" ON "exam_sessions"("academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_papers_assessment_id_key" ON "exam_papers"("assessment_id");

-- CreateIndex
CREATE INDEX "exam_papers_institution_id_idx" ON "exam_papers"("institution_id");

-- CreateIndex
CREATE INDEX "exam_papers_exam_session_id_idx" ON "exam_papers"("exam_session_id");

-- CreateIndex
CREATE INDEX "exam_supervisors_institution_id_idx" ON "exam_supervisors"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_supervisors_exam_paper_id_teacher_id_key" ON "exam_supervisors"("exam_paper_id", "teacher_id");

-- CreateIndex
CREATE INDEX "exam_candidates_institution_id_idx" ON "exam_candidates"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "exam_candidates_exam_session_id_student_id_key" ON "exam_candidates"("exam_session_id", "student_id");

-- CreateIndex
CREATE INDEX "subject_averages_institution_id_idx" ON "subject_averages"("institution_id");

-- CreateIndex
CREATE INDEX "subject_averages_class_id_subject_id_idx" ON "subject_averages"("class_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "subject_averages_student_id_class_id_subject_id_key" ON "subject_averages"("student_id", "class_id", "subject_id");

-- AddForeignKey
ALTER TABLE "grade_scales" ADD CONSTRAINT "grade_scales_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_grade_scale_id_fkey" FOREIGN KEY ("grade_scale_id") REFERENCES "grade_scales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_exam_session_id_fkey" FOREIGN KEY ("exam_session_id") REFERENCES "exam_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grade_corrections" ADD CONSTRAINT "grade_corrections_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grade_corrections" ADD CONSTRAINT "grade_corrections_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sessions" ADD CONSTRAINT "exam_sessions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_papers" ADD CONSTRAINT "exam_papers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_papers" ADD CONSTRAINT "exam_papers_exam_session_id_fkey" FOREIGN KEY ("exam_session_id") REFERENCES "exam_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_papers" ADD CONSTRAINT "exam_papers_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_supervisors" ADD CONSTRAINT "exam_supervisors_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_supervisors" ADD CONSTRAINT "exam_supervisors_exam_paper_id_fkey" FOREIGN KEY ("exam_paper_id") REFERENCES "exam_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_candidates" ADD CONSTRAINT "exam_candidates_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_candidates" ADD CONSTRAINT "exam_candidates_exam_session_id_fkey" FOREIGN KEY ("exam_session_id") REFERENCES "exam_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_candidates" ADD CONSTRAINT "exam_candidates_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_averages" ADD CONSTRAINT "subject_averages_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_averages" ADD CONSTRAINT "subject_averages_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes métier (module 12) ─────────────────────────────────────────────
ALTER TABLE "grade_scales" ADD CONSTRAINT "grade_scales_shape_check" CHECK (
  ("kind" = 'numeric' AND "max" IS NOT NULL AND "max" > 0 AND "levels" IS NULL)
  OR ("kind" = 'levels' AND "max" IS NULL AND "levels" IS NOT NULL AND NOT "is_percent"));
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_coefficient_check" CHECK ("coefficient" > 0);
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_validated_check" CHECK (
  ("status" = 'validated') = ("validated_at" IS NOT NULL));
-- Une note : valeur (barème numérique) ou niveau (barème par niveaux) si notée ; rien si absent ou dispensé.
ALTER TABLE "grades" ADD CONSTRAINT "grades_value_check" CHECK (
  ("state" = 'graded' AND (("value" IS NOT NULL AND "value" >= 0) <> ("level_code" IS NOT NULL)))
  OR ("state" <> 'graded' AND "value" IS NULL AND "level_code" IS NULL));
ALTER TABLE "grade_corrections" ADD CONSTRAINT "grade_corrections_review_check" CHECK (
  ("status" = 'pending') = ("reviewed_at" IS NULL));
ALTER TABLE "exam_sessions" ADD CONSTRAINT "exam_sessions_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "exam_papers" ADD CONSTRAINT "exam_papers_times_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "exam_candidates" ADD CONSTRAINT "exam_candidates_exclusion_check" CHECK (
  ("excluded_at" IS NULL) = ("exclusion_reason" IS NULL));

-- Notes et corrections ne sont jamais supprimées ; une correction examinée est figée.
CREATE FUNCTION educore_grades_no_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Les notes ne sont jamais supprimées (%).', TG_TABLE_NAME;
END $$;
CREATE TRIGGER grades_no_delete BEFORE DELETE ON "grades"
  FOR EACH ROW EXECUTE FUNCTION educore_grades_no_delete();
CREATE TRIGGER grade_corrections_no_delete BEFORE DELETE ON "grade_corrections"
  FOR EACH ROW EXECUTE FUNCTION educore_grades_no_delete();
CREATE TRIGGER subject_averages_no_delete BEFORE DELETE ON "subject_averages"
  FOR EACH ROW EXECUTE FUNCTION educore_grades_no_delete();
CREATE TRIGGER exam_candidates_no_delete BEFORE DELETE ON "exam_candidates"
  FOR EACH ROW EXECUTE FUNCTION educore_grades_no_delete();

CREATE FUNCTION educore_grade_correction_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'Une demande de correction examinée ne peut plus être modifiée.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER grade_corrections_guard BEFORE UPDATE ON "grade_corrections"
  FOR EACH ROW EXECUTE FUNCTION educore_grade_correction_guard();

-- Note verrouillée : modifiable seulement par l'application d'une correction approuvée, dans la même transaction
-- (`set_config('educore.grade_correction', 'on', true)`).
CREATE FUNCTION educore_grade_lock_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.locked_at IS NOT NULL
     AND coalesce(current_setting('educore.grade_correction', true), '') <> 'on'
     AND (NEW.state IS DISTINCT FROM OLD.state OR NEW.value IS DISTINCT FROM OLD.value
          OR NEW.level_code IS DISTINCT FROM OLD.level_code OR NEW.locked_at IS DISTINCT FROM OLD.locked_at) THEN
    RAISE EXCEPTION 'Note verrouillée : toute modification passe par une demande de correction approuvée.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER grades_lock_guard BEFORE UPDATE ON "grades"
  FOR EACH ROW EXECUTE FUNCTION educore_grade_lock_guard();

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['grade_scales', 'assessments', 'grades', 'grade_corrections', 'exam_sessions',
                           'exam_papers', 'exam_supervisors', 'exam_candidates', 'subject_averages']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

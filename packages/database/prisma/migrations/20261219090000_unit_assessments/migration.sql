-- Module 12 (complément, D-52) : évaluations d'UE (examen et rattrapage notés une fois par UE), responsables d'UE
-- par classe (module 09), notes de composantes d'UE calculées.

-- AlterTable
ALTER TABLE "assessments" ADD COLUMN     "teaching_unit_id" UUID,
ALTER COLUMN "subject_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "unit_responsibles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "teaching_unit_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "unit_responsibles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unit_marks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "teaching_unit_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "components" JSONB NOT NULL,
    "grading_rule_id" UUID NOT NULL,
    "rule_version" INTEGER NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unit_marks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "unit_responsibles_institution_id_idx" ON "unit_responsibles"("institution_id");

-- CreateIndex
CREATE INDEX "unit_responsibles_teacher_id_idx" ON "unit_responsibles"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "unit_responsibles_class_id_teaching_unit_id_key" ON "unit_responsibles"("class_id", "teaching_unit_id");

-- CreateIndex
CREATE INDEX "unit_marks_institution_id_idx" ON "unit_marks"("institution_id");

-- CreateIndex
CREATE INDEX "unit_marks_class_id_teaching_unit_id_idx" ON "unit_marks"("class_id", "teaching_unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "unit_marks_student_id_class_id_teaching_unit_id_key" ON "unit_marks"("student_id", "class_id", "teaching_unit_id");

-- CreateIndex
CREATE INDEX "assessments_class_id_teaching_unit_id_idx" ON "assessments"("class_id", "teaching_unit_id");

-- AddForeignKey
ALTER TABLE "unit_responsibles" ADD CONSTRAINT "unit_responsibles_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unit_marks" ADD CONSTRAINT "unit_marks_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unit_marks" ADD CONSTRAINT "unit_marks_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes ────────────────────────────────────────────────────────────────
-- Une évaluation porte sur une matière ou sur une UE, jamais les deux.
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_target_check"
  CHECK (num_nonnulls(subject_id, teaching_unit_id) = 1);

-- Notes d'UE calculées : jamais supprimées (recalculées en place).
CREATE TRIGGER unit_marks_no_delete BEFORE DELETE ON "unit_marks"
  FOR EACH ROW EXECUTE FUNCTION educore_grades_no_delete();

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['unit_responsibles', 'unit_marks']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

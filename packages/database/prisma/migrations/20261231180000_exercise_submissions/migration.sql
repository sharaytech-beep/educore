-- Exercices à rendre (D-107) : un support de cours peut être un exercice avec une date limite ; chaque étudiant de
-- la classe y dépose son travail (un rendu par étudiant, remplaçable avant la date limite), l'enseignant le commente.
CREATE TYPE "CourseMaterialKind" AS ENUM ('material', 'exercise');

ALTER TABLE "course_materials"
  ADD COLUMN "kind" "CourseMaterialKind" NOT NULL DEFAULT 'material',
  ADD COLUMN "due_at" TIMESTAMPTZ(3);

CREATE TABLE "material_submissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "material_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "comment" TEXT,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "feedback" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "material_submissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "material_submissions_material_id_student_id_key" ON "material_submissions"("material_id", "student_id");
CREATE INDEX "material_submissions_institution_id_idx" ON "material_submissions"("institution_id");
CREATE INDEX "material_submissions_student_id_idx" ON "material_submissions"("student_id");

ALTER TABLE "material_submissions" ADD CONSTRAINT "material_submissions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "material_submissions" ADD CONSTRAINT "material_submissions_material_id_fkey" FOREIGN KEY ("material_id") REFERENCES "course_materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "material_submissions" ADD CONSTRAINT "material_submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "material_submissions" ADD CONSTRAINT "material_submissions_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Une date limite n'a de sens que pour un exercice.
ALTER TABLE "course_materials" ADD CONSTRAINT "course_materials_due_at_check"
  CHECK ("due_at" IS NULL OR "kind" = 'exercise');

-- ─── Isolation des établissements ────────────────────────────────────────────
ALTER TABLE "material_submissions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "material_submissions"
  USING (institution_id = educore_current_institution())
  WITH CHECK (institution_id = educore_current_institution());

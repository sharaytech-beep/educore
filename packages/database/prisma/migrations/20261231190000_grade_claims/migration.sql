-- Réclamations des étudiants sur leurs notes validées (D-108) : l'enseignant répond ; fondée, elle donne lieu à une
-- demande de correction (D-47) que la direction des études approuve.
CREATE TYPE "GradeClaimStatus" AS ENUM ('pending', 'founded', 'rejected');

CREATE TABLE "grade_claims" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "grade_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "GradeClaimStatus" NOT NULL DEFAULT 'pending',
    "response" TEXT,
    "responded_by_id" UUID,
    "responded_at" TIMESTAMPTZ(3),
    "correction_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "grade_claims_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "grade_claims_institution_id_status_idx" ON "grade_claims"("institution_id", "status");
CREATE INDEX "grade_claims_grade_id_idx" ON "grade_claims"("grade_id");
CREATE INDEX "grade_claims_student_id_idx" ON "grade_claims"("student_id");
-- Une seule réclamation en attente par note.
CREATE UNIQUE INDEX "grade_claims_one_pending" ON "grade_claims"("grade_id") WHERE "status" = 'pending';

ALTER TABLE "grade_claims" ADD CONSTRAINT "grade_claims_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grade_claims" ADD CONSTRAINT "grade_claims_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grade_claims" ADD CONSTRAINT "grade_claims_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grade_claims" ADD CONSTRAINT "grade_claims_correction_id_fkey" FOREIGN KEY ("correction_id") REFERENCES "grade_corrections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "grade_claims" ADD CONSTRAINT "grade_claims_reason_check" CHECK (length(btrim("reason")) > 0);
-- Une réponse accompagne toute réclamation close.
ALTER TABLE "grade_claims" ADD CONSTRAINT "grade_claims_response_check"
  CHECK ("status" = 'pending' OR ("response" IS NOT NULL AND "responded_at" IS NOT NULL));

ALTER TABLE "grade_claims" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "grade_claims"
  USING (institution_id = educore_current_institution())
  WITH CHECK (institution_id = educore_current_institution());

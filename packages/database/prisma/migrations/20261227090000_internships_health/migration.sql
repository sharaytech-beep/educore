-- Modules 21 (stages et entreprises) et 20 (extension santé : services, rotations, carnet de stage).
-- CreateTable
CREATE TABLE "partner_organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sector" TEXT,
    "address" TEXT,
    "city" TEXT,
    "contact_name" TEXT,
    "contact_phone" TEXT,
    "contact_email" TEXT,
    "agreement_start" DATE,
    "agreement_end" DATE,
    "agreement_file_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "partner_organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internship_supervisors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "title" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "internship_supervisors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "care_unit_id" UUID,
    "supervisor_id" UUID,
    "tutor_id" UUID,
    "rotation_plan_id" UUID,
    "rotation_period" INTEGER,
    "title" TEXT NOT NULL,
    "objectives" TEXT,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "report_file_id" UUID,
    "report_submitted_at" TIMESTAMPTZ(3),
    "supervisor_score" DECIMAL(5,2),
    "supervisor_comment" TEXT,
    "supervisor_evaluated_at" TIMESTAMPTZ(3),
    "tutor_score" DECIMAL(5,2),
    "tutor_comment" TEXT,
    "tutor_evaluated_at" TIMESTAMPTZ(3),
    "defense_at" TIMESTAMPTZ(3),
    "defense_room" TEXT,
    "defense_jury" TEXT,
    "defense_score" DECIMAL(5,2),
    "final_score" DECIMAL(5,2),
    "assessment_id" UUID,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "internships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internship_attendances" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "internship_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "comment" TEXT,
    "recorded_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "internship_attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_units" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "care_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rotation_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "periods" JSONB NOT NULL,
    "care_unit_ids" UUID[],
    "status" TEXT NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "rotation_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competency_frameworks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "program_id" UUID,
    "level_rank" INTEGER,
    "name" TEXT NOT NULL,
    "validated_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "competency_frameworks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competencies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "framework_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "competencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_acts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "competency_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "target_count" INTEGER NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "clinical_acts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "logbook_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "internship_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "act_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "mode" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'declared',
    "review_comment" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "logbook_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competency_evaluations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "internship_id" UUID NOT NULL,
    "competency_id" UUID NOT NULL,
    "level" TEXT NOT NULL,
    "comment" TEXT,
    "evaluated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "competency_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partner_organizations_institution_id_name_idx" ON "partner_organizations"("institution_id", "name");

-- CreateIndex
CREATE INDEX "internship_supervisors_institution_id_organization_id_idx" ON "internship_supervisors"("institution_id", "organization_id");

-- CreateIndex
CREATE INDEX "internship_supervisors_user_id_idx" ON "internship_supervisors"("user_id");

-- CreateIndex
CREATE INDEX "internships_institution_id_status_idx" ON "internships"("institution_id", "status");

-- CreateIndex
CREATE INDEX "internships_student_id_idx" ON "internships"("student_id");

-- CreateIndex
CREATE INDEX "internships_care_unit_id_start_date_end_date_idx" ON "internships"("care_unit_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "internships_supervisor_id_idx" ON "internships"("supervisor_id");

-- CreateIndex
CREATE INDEX "internship_attendances_institution_id_idx" ON "internship_attendances"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "internship_attendances_internship_id_date_key" ON "internship_attendances"("internship_id", "date");

-- CreateIndex
CREATE INDEX "care_units_institution_id_organization_id_idx" ON "care_units"("institution_id", "organization_id");

-- CreateIndex
CREATE INDEX "rotation_plans_institution_id_class_id_idx" ON "rotation_plans"("institution_id", "class_id");

-- CreateIndex
CREATE INDEX "competency_frameworks_institution_id_program_id_idx" ON "competency_frameworks"("institution_id", "program_id");

-- CreateIndex
CREATE INDEX "competencies_framework_id_idx" ON "competencies"("framework_id");

-- CreateIndex
CREATE INDEX "competencies_institution_id_idx" ON "competencies"("institution_id");

-- CreateIndex
CREATE INDEX "clinical_acts_competency_id_idx" ON "clinical_acts"("competency_id");

-- CreateIndex
CREATE INDEX "clinical_acts_institution_id_idx" ON "clinical_acts"("institution_id");

-- CreateIndex
CREATE INDEX "logbook_entries_internship_id_status_idx" ON "logbook_entries"("internship_id", "status");

-- CreateIndex
CREATE INDEX "logbook_entries_student_id_idx" ON "logbook_entries"("student_id");

-- CreateIndex
CREATE INDEX "logbook_entries_institution_id_idx" ON "logbook_entries"("institution_id");

-- CreateIndex
CREATE INDEX "competency_evaluations_internship_id_competency_id_idx" ON "competency_evaluations"("internship_id", "competency_id");

-- CreateIndex
CREATE INDEX "competency_evaluations_institution_id_idx" ON "competency_evaluations"("institution_id");

-- AddForeignKey
ALTER TABLE "partner_organizations" ADD CONSTRAINT "partner_organizations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_organizations" ADD CONSTRAINT "partner_organizations_agreement_file_id_fkey" FOREIGN KEY ("agreement_file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internship_supervisors" ADD CONSTRAINT "internship_supervisors_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internship_supervisors" ADD CONSTRAINT "internship_supervisors_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "partner_organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internship_supervisors" ADD CONSTRAINT "internship_supervisors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "partner_organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_care_unit_id_fkey" FOREIGN KEY ("care_unit_id") REFERENCES "care_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "internship_supervisors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_tutor_id_fkey" FOREIGN KEY ("tutor_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_rotation_plan_id_fkey" FOREIGN KEY ("rotation_plan_id") REFERENCES "rotation_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_report_file_id_fkey" FOREIGN KEY ("report_file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internship_attendances" ADD CONSTRAINT "internship_attendances_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internship_attendances" ADD CONSTRAINT "internship_attendances_internship_id_fkey" FOREIGN KEY ("internship_id") REFERENCES "internships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_units" ADD CONSTRAINT "care_units_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_units" ADD CONSTRAINT "care_units_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "partner_organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rotation_plans" ADD CONSTRAINT "rotation_plans_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rotation_plans" ADD CONSTRAINT "rotation_plans_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_frameworks" ADD CONSTRAINT "competency_frameworks_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_frameworks" ADD CONSTRAINT "competency_frameworks_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competencies" ADD CONSTRAINT "competencies_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competencies" ADD CONSTRAINT "competencies_framework_id_fkey" FOREIGN KEY ("framework_id") REFERENCES "competency_frameworks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_acts" ADD CONSTRAINT "clinical_acts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_acts" ADD CONSTRAINT "clinical_acts_competency_id_fkey" FOREIGN KEY ("competency_id") REFERENCES "competencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_internship_id_fkey" FOREIGN KEY ("internship_id") REFERENCES "internships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_act_id_fkey" FOREIGN KEY ("act_id") REFERENCES "clinical_acts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_evaluations" ADD CONSTRAINT "competency_evaluations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_evaluations" ADD CONSTRAINT "competency_evaluations_internship_id_fkey" FOREIGN KEY ("internship_id") REFERENCES "internships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competency_evaluations" ADD CONSTRAINT "competency_evaluations_competency_id_fkey" FOREIGN KEY ("competency_id") REFERENCES "competencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contrôles ───
ALTER TABLE "partner_organizations" ADD CONSTRAINT "partner_organizations_name_check" CHECK (length(btrim("name")) > 0);
ALTER TABLE "partner_organizations" ADD CONSTRAINT "partner_organizations_kind_check"
  CHECK ("kind" IN ('hospital', 'health_center', 'company', 'other'));
ALTER TABLE "partner_organizations" ADD CONSTRAINT "partner_organizations_agreement_check"
  CHECK ("agreement_end" IS NULL OR "agreement_start" IS NULL OR "agreement_end" >= "agreement_start");
ALTER TABLE "internships" ADD CONSTRAINT "internships_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "internships" ADD CONSTRAINT "internships_status_check"
  CHECK ("status" IN ('planned', 'ongoing', 'completed', 'validated', 'cancelled'));
ALTER TABLE "internships" ADD CONSTRAINT "internships_scores_check"
  CHECK (("supervisor_score" IS NULL OR "supervisor_score" BETWEEN 0 AND 20)
     AND ("tutor_score" IS NULL OR "tutor_score" BETWEEN 0 AND 20)
     AND ("defense_score" IS NULL OR "defense_score" BETWEEN 0 AND 20)
     AND ("final_score" IS NULL OR "final_score" BETWEEN 0 AND 20));
ALTER TABLE "internships" ADD CONSTRAINT "internships_cancel_check"
  CHECK ("status" <> 'cancelled' OR "cancel_reason" IS NOT NULL);
ALTER TABLE "internship_attendances" ADD CONSTRAINT "internship_attendances_status_check"
  CHECK ("status" IN ('present', 'absent', 'late', 'excused'));
ALTER TABLE "care_units" ADD CONSTRAINT "care_units_capacity_check" CHECK ("capacity" > 0);
ALTER TABLE "rotation_plans" ADD CONSTRAINT "rotation_plans_status_check" CHECK ("status" IN ('draft', 'published'));
ALTER TABLE "clinical_acts" ADD CONSTRAINT "clinical_acts_mode_check" CHECK ("mode" IN ('observe', 'perform'));
ALTER TABLE "clinical_acts" ADD CONSTRAINT "clinical_acts_target_check" CHECK ("target_count" > 0);
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_mode_check" CHECK ("mode" IN ('observed', 'performed'));
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_count_check" CHECK ("count" BETWEEN 1 AND 100);
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_status_check"
  CHECK ("status" IN ('declared', 'validated', 'rejected'));
-- Aucune donnée de patient : notes courtes seulement (PRD §12).
ALTER TABLE "logbook_entries" ADD CONSTRAINT "logbook_entries_note_check"
  CHECK ("note" IS NULL OR length("note") <= 300);
ALTER TABLE "competency_evaluations" ADD CONSTRAINT "competency_evaluations_level_check"
  CHECK ("level" IN ('not_acquired', 'in_progress', 'acquired'));
-- Historique des évaluations de compétences : ajout seul.
CREATE TRIGGER competency_evaluations_append_only BEFORE UPDATE OR DELETE ON "competency_evaluations"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();

-- ─── Isolation par établissement ───
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['partner_organizations', 'internship_supervisors', 'internships', 'internship_attendances',
    'care_units', 'rotation_plans', 'competency_frameworks', 'competencies', 'clinical_acts', 'logbook_entries',
    'competency_evaluations']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

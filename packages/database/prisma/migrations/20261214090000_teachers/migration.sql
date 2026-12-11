-- CreateEnum
CREATE TYPE "TeacherStatus" AS ENUM ('permanent', 'adjunct');

-- CreateEnum
CREATE TYPE "TeacherContractType" AS ENUM ('permanent', 'fixed_term', 'adjunct');

-- CreateEnum
CREATE TYPE "TeachingHoursStatus" AS ENUM ('pending', 'validated', 'rejected');

-- CreateEnum
CREATE TYPE "VacationStatus" AS ENUM ('validated', 'paid', 'cancelled');

-- CreateTable
CREATE TABLE "teachers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "user_id" UUID,
    "employee_number" TEXT,
    "title" TEXT,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "sex" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "status" "TeacherStatus" NOT NULL DEFAULT 'adjunct',
    "specialties" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "highest_degree" TEXT,
    "experience_years" INTEGER,
    "department_id" UUID,
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "teacher_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "type" "TeacherContractType" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "hourly_rate" BIGINT,
    "annual_hours" INTEGER,
    "reference" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "teacher_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_availability" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "teacher_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_unavailabilities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "teacher_unavailabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "course_type" "CourseType" NOT NULL,
    "planned_hours" INTEGER NOT NULL,
    "notes" TEXT,
    "ended_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "teaching_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_hours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "session_date" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "schedule_session_id" UUID,
    "status" "TeachingHoursStatus" NOT NULL DEFAULT 'pending',
    "note" TEXT,
    "review_note" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "vacation_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "teaching_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_vacations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "amount" BIGINT NOT NULL,
    "breakdown" JSONB NOT NULL,
    "status" "VacationStatus" NOT NULL DEFAULT 'validated',
    "validated_by_id" UUID,
    "validated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(3),
    "paid_by_id" UUID,
    "payment_reference" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "teacher_vacations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "teachers_institution_id_idx" ON "teachers"("institution_id");

-- CreateIndex
CREATE INDEX "teachers_institution_id_last_name_first_name_idx" ON "teachers"("institution_id", "last_name", "first_name");

-- CreateIndex
CREATE INDEX "teacher_documents_institution_id_idx" ON "teacher_documents"("institution_id");

-- CreateIndex
CREATE INDEX "teacher_documents_teacher_id_idx" ON "teacher_documents"("teacher_id");

-- CreateIndex
CREATE INDEX "teacher_contracts_institution_id_idx" ON "teacher_contracts"("institution_id");

-- CreateIndex
CREATE INDEX "teacher_contracts_teacher_id_idx" ON "teacher_contracts"("teacher_id");

-- CreateIndex
CREATE INDEX "teacher_availability_institution_id_idx" ON "teacher_availability"("institution_id");

-- CreateIndex
CREATE INDEX "teacher_availability_teacher_id_idx" ON "teacher_availability"("teacher_id");

-- CreateIndex
CREATE INDEX "teacher_unavailabilities_institution_id_idx" ON "teacher_unavailabilities"("institution_id");

-- CreateIndex
CREATE INDEX "teacher_unavailabilities_teacher_id_starts_at_idx" ON "teacher_unavailabilities"("teacher_id", "starts_at");

-- CreateIndex
CREATE INDEX "teaching_assignments_institution_id_idx" ON "teaching_assignments"("institution_id");

-- CreateIndex
CREATE INDEX "teaching_assignments_teacher_id_academic_year_id_idx" ON "teaching_assignments"("teacher_id", "academic_year_id");

-- CreateIndex
CREATE INDEX "teaching_assignments_class_id_subject_id_idx" ON "teaching_assignments"("class_id", "subject_id");

-- CreateIndex
CREATE INDEX "teaching_hours_institution_id_idx" ON "teaching_hours"("institution_id");

-- CreateIndex
CREATE INDEX "teaching_hours_teacher_id_session_date_idx" ON "teaching_hours"("teacher_id", "session_date");

-- CreateIndex
CREATE INDEX "teaching_hours_assignment_id_idx" ON "teaching_hours"("assignment_id");

-- CreateIndex
CREATE INDEX "teacher_vacations_institution_id_idx" ON "teacher_vacations"("institution_id");

-- CreateIndex
CREATE INDEX "teacher_vacations_teacher_id_idx" ON "teacher_vacations"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "teacher_vacations_institution_id_reference_key" ON "teacher_vacations"("institution_id", "reference");

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_documents" ADD CONSTRAINT "teacher_documents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_documents" ADD CONSTRAINT "teacher_documents_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_contracts" ADD CONSTRAINT "teacher_contracts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_contracts" ADD CONSTRAINT "teacher_contracts_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_availability" ADD CONSTRAINT "teacher_availability_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_availability" ADD CONSTRAINT "teacher_availability_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_unavailabilities" ADD CONSTRAINT "teacher_unavailabilities_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_unavailabilities" ADD CONSTRAINT "teacher_unavailabilities_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "teaching_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_vacation_id_fkey" FOREIGN KEY ("vacation_id") REFERENCES "teacher_vacations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_vacations" ADD CONSTRAINT "teacher_vacations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_vacations" ADD CONSTRAINT "teacher_vacations_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Règles du module 09 garanties par PostgreSQL ───────────────────────────────

-- Un compte utilisateur porte au plus un profil enseignant actif par établissement.
CREATE UNIQUE INDEX "teachers_user_unique" ON "teachers" ("institution_id", "user_id")
  WHERE "user_id" IS NOT NULL AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX "teachers_employee_number_unique" ON "teachers" ("institution_id", "employee_number")
  WHERE "employee_number" IS NOT NULL AND "deleted_at" IS NULL;
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_experience_check"
  CHECK ("experience_years" IS NULL OR "experience_years" BETWEEN 0 AND 70);

ALTER TABLE "teacher_contracts" ADD CONSTRAINT "teacher_contracts_dates_check"
  CHECK ("end_date" IS NULL OR "end_date" >= "start_date");
ALTER TABLE "teacher_contracts" ADD CONSTRAINT "teacher_contracts_rate_check"
  CHECK ("hourly_rate" IS NULL OR "hourly_rate" >= 0);
ALTER TABLE "teacher_contracts" ADD CONSTRAINT "teacher_contracts_hours_check"
  CHECK ("annual_hours" IS NULL OR "annual_hours" BETWEEN 0 AND 3000);
-- Deux contrats d'un même enseignant ne se chevauchent jamais (fin vide = sans terme).
ALTER TABLE "teacher_contracts" ADD CONSTRAINT "teacher_contracts_no_overlap"
  EXCLUDE USING gist ("teacher_id" WITH =, daterange("start_date", "end_date", '[]') WITH &&)
  WHERE ("deleted_at" IS NULL);

ALTER TABLE "teacher_availability" ADD CONSTRAINT "teacher_availability_slot_check"
  CHECK ("weekday" BETWEEN 1 AND 7 AND "start_minute" >= 0 AND "end_minute" <= 1440
         AND "start_minute" < "end_minute");
ALTER TABLE "teacher_unavailabilities" ADD CONSTRAINT "teacher_unavailabilities_range_check"
  CHECK ("ends_at" > "starts_at");

ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_hours_check"
  CHECK ("planned_hours" BETWEEN 0 AND 2000);
CREATE UNIQUE INDEX "teaching_assignments_active_unique"
  ON "teaching_assignments" ("teacher_id", "class_id", "subject_id", "course_type") WHERE "ended_at" IS NULL;

ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_minutes_check"
  CHECK ("minutes" BETWEEN 1 AND 720);
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_source_check"
  CHECK ("source" IN ('manual', 'schedule'));
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_review_check"
  CHECK (("status" = 'pending') = ("reviewed_at" IS NULL));
ALTER TABLE "teaching_hours" ADD CONSTRAINT "teaching_hours_vacation_check"
  CHECK ("vacation_id" IS NULL OR "status" = 'validated');
CREATE UNIQUE INDEX "teaching_hours_schedule_session_unique" ON "teaching_hours" ("schedule_session_id")
  WHERE "schedule_session_id" IS NOT NULL AND "status" <> 'rejected';

-- Une heure validée est verrouillée : seul son rattachement à un état de vacation peut changer ; jamais supprimée.
CREATE FUNCTION educore_teaching_hours_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Une heure d''enseignement ne peut pas être supprimée : rejetez-la.';
  END IF;
  IF OLD.status <> 'pending' AND
     (NEW.teacher_id, NEW.assignment_id, NEW.session_date, NEW.minutes, NEW.status, NEW.source,
      NEW.schedule_session_id, NEW.reviewed_at, NEW.reviewed_by_id)
     IS DISTINCT FROM
     (OLD.teacher_id, OLD.assignment_id, OLD.session_date, OLD.minutes, OLD.status, OLD.source,
      OLD.schedule_session_id, OLD.reviewed_at, OLD.reviewed_by_id) THEN
    RAISE EXCEPTION 'Une heure validée ou rejetée est verrouillée.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER teaching_hours_guard BEFORE UPDATE OR DELETE ON "teaching_hours"
  FOR EACH ROW EXECUTE FUNCTION educore_teaching_hours_guard();

ALTER TABLE "teacher_vacations" ADD CONSTRAINT "teacher_vacations_amounts_check"
  CHECK ("minutes" > 0 AND "amount" >= 0 AND "period_end" >= "period_start");
ALTER TABLE "teacher_vacations" ADD CONSTRAINT "teacher_vacations_state_check"
  CHECK (("status" = 'paid') = ("paid_at" IS NOT NULL)
     AND ("status" = 'cancelled') = ("cancelled_at" IS NOT NULL)
     AND ("cancelled_at" IS NULL OR "cancel_reason" IS NOT NULL));

-- Un état de vacation n'est jamais supprimé ; son montant est figé ; il ne quitte l'état « validé » qu'une fois.
CREATE FUNCTION educore_teacher_vacation_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un état de vacation ne peut pas être supprimé : annulez-le avec un motif.';
  END IF;
  IF (NEW.teacher_id, NEW.reference, NEW.period_start, NEW.period_end, NEW.minutes, NEW.amount, NEW.breakdown,
      NEW.validated_at, NEW.validated_by_id)
     IS DISTINCT FROM
     (OLD.teacher_id, OLD.reference, OLD.period_start, OLD.period_end, OLD.minutes, OLD.amount, OLD.breakdown,
      OLD.validated_at, OLD.validated_by_id) THEN
    RAISE EXCEPTION 'Le montant et la période d''un état de vacation sont figés.';
  END IF;
  IF OLD.status <> 'validated' AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Cet état de vacation est déjà payé ou annulé.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER teacher_vacations_guard BEFORE UPDATE OR DELETE ON "teacher_vacations"
  FOR EACH ROW EXECUTE FUNCTION educore_teacher_vacation_guard();

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['teachers', 'teacher_documents', 'teacher_contracts', 'teacher_availability',
                           'teacher_unavailabilities', 'teaching_assignments', 'teaching_hours', 'teacher_vacations']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

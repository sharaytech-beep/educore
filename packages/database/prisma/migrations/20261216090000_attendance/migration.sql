-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('present', 'absent', 'late', 'excused');

-- CreateEnum
CREATE TYPE "AttendanceMethod" AS ENUM ('manual', 'qr', 'supervisor');

-- CreateEnum
CREATE TYPE "JustificationStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateTable
CREATE TABLE "attendance_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "lock_delay_hours" INTEGER NOT NULL DEFAULT 48,
    "qr_late_after_minutes" INTEGER NOT NULL DEFAULT 15,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "attendance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "schedule_session_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "locks_at" TIMESTAMPTZ(3) NOT NULL,
    "qr_secret" TEXT NOT NULL,
    "qr_open_until" TIMESTAMPTZ(3),
    "taken_at" TIMESTAMPTZ(3),
    "taken_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "late_minutes" INTEGER,
    "method" "AttendanceMethod" NOT NULL DEFAULT 'manual',
    "note" TEXT,
    "justification_id" UUID,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_corrections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "old_status" "AttendanceStatus",
    "new_status" "AttendanceStatus" NOT NULL,
    "old_late_minutes" INTEGER,
    "new_late_minutes" INTEGER,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "attendance_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_qr_scans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "window" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_qr_scans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "absence_justifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "from_date" DATE NOT NULL,
    "to_date" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "file_id" UUID,
    "status" "JustificationStatus" NOT NULL DEFAULT 'pending',
    "review_note" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "reviewed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "absence_justifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_thresholds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "program_id" UUID,
    "max_absences" INTEGER,
    "max_absence_rate" INTEGER,
    "max_lates" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "attendance_thresholds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attendance_settings_institution_id_key" ON "attendance_settings"("institution_id");

-- CreateIndex
CREATE INDEX "attendance_sessions_institution_id_idx" ON "attendance_sessions"("institution_id");

-- CreateIndex
CREATE INDEX "attendance_sessions_class_id_starts_at_idx" ON "attendance_sessions"("class_id", "starts_at");

-- CreateIndex
CREATE INDEX "attendance_sessions_academic_year_id_idx" ON "attendance_sessions"("academic_year_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_schedule_session_id_key" ON "attendance_sessions"("schedule_session_id");

-- CreateIndex
CREATE INDEX "attendance_records_institution_id_idx" ON "attendance_records"("institution_id");

-- CreateIndex
CREATE INDEX "attendance_records_student_id_idx" ON "attendance_records"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_records_attendance_session_id_student_id_key" ON "attendance_records"("attendance_session_id", "student_id");

-- CreateIndex
CREATE INDEX "attendance_corrections_institution_id_idx" ON "attendance_corrections"("institution_id");

-- CreateIndex
CREATE INDEX "attendance_corrections_record_id_idx" ON "attendance_corrections"("record_id");

-- CreateIndex
CREATE INDEX "attendance_qr_scans_institution_id_idx" ON "attendance_qr_scans"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_qr_scans_attendance_session_id_student_id_key" ON "attendance_qr_scans"("attendance_session_id", "student_id");

-- CreateIndex
CREATE INDEX "absence_justifications_institution_id_idx" ON "absence_justifications"("institution_id");

-- CreateIndex
CREATE INDEX "absence_justifications_student_id_status_idx" ON "absence_justifications"("student_id", "status");

-- CreateIndex
CREATE INDEX "attendance_thresholds_institution_id_idx" ON "attendance_thresholds"("institution_id");

-- CreateIndex
CREATE INDEX "attendance_alerts_institution_id_idx" ON "attendance_alerts"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_alerts_student_id_academic_year_id_kind_key" ON "attendance_alerts"("student_id", "academic_year_id", "kind");

-- AddForeignKey
ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_schedule_session_id_fkey" FOREIGN KEY ("schedule_session_id") REFERENCES "schedule_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_justification_id_fkey" FOREIGN KEY ("justification_id") REFERENCES "absence_justifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "attendance_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_qr_scans" ADD CONSTRAINT "attendance_qr_scans_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_qr_scans" ADD CONSTRAINT "attendance_qr_scans_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absence_justifications" ADD CONSTRAINT "absence_justifications_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absence_justifications" ADD CONSTRAINT "absence_justifications_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "absence_justifications" ADD CONSTRAINT "absence_justifications_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_thresholds" ADD CONSTRAINT "attendance_thresholds_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_thresholds" ADD CONSTRAINT "attendance_thresholds_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_alerts" ADD CONSTRAINT "attendance_alerts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_alerts" ADD CONSTRAINT "attendance_alerts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes du module 11 (écrites à la main) ──────────────────────────────

ALTER TABLE "attendance_settings" ADD CONSTRAINT "attendance_settings_values_check"
  CHECK ("lock_delay_hours" BETWEEN 0 AND 720 AND "qr_late_after_minutes" BETWEEN 0 AND 240);

ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_range_check"
  CHECK ("ends_at" > "starts_at" AND "locks_at" >= "ends_at");

-- Retard : minutes obligatoires (1 à 600) ; autres statuts : pas de minutes.
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_late_check"
  CHECK ((status = 'late' AND late_minutes BETWEEN 1 AND 600) OR (status <> 'late' AND late_minutes IS NULL));

ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_reason_check"
  CHECK (length(trim("reason")) > 0);

ALTER TABLE "absence_justifications" ADD CONSTRAINT "absence_justifications_dates_check"
  CHECK ("to_date" >= "from_date" AND "to_date" - "from_date" <= 92);
ALTER TABLE "absence_justifications" ADD CONSTRAINT "absence_justifications_review_check"
  CHECK (("status" = 'pending') = ("reviewed_at" IS NULL));

ALTER TABLE "attendance_thresholds" ADD CONSTRAINT "attendance_thresholds_values_check"
  CHECK (("max_absences" IS NULL OR "max_absences" > 0)
     AND ("max_absence_rate" IS NULL OR "max_absence_rate" BETWEEN 1 AND 100)
     AND ("max_lates" IS NULL OR "max_lates" > 0));
-- Une règle par formation, et une seule règle par défaut (formation nulle).
CREATE UNIQUE INDEX "attendance_thresholds_program_unique"
  ON "attendance_thresholds" ("institution_id", COALESCE("program_id", '00000000-0000-0000-0000-000000000000'::uuid));

-- Historique : lignes d'appel, corrections, justificatifs et alertes ne sont jamais supprimés ; corrections en ajout seul ;
-- un justificatif traité est figé.
CREATE FUNCTION educore_attendance_no_delete() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Les données de présence ne sont jamais supprimées (%).', TG_TABLE_NAME;
END $$;
CREATE TRIGGER attendance_records_no_delete BEFORE DELETE ON "attendance_records"
  FOR EACH ROW EXECUTE FUNCTION educore_attendance_no_delete();
CREATE TRIGGER attendance_sessions_no_delete BEFORE DELETE ON "attendance_sessions"
  FOR EACH ROW EXECUTE FUNCTION educore_attendance_no_delete();
CREATE TRIGGER absence_justifications_no_delete BEFORE DELETE ON "absence_justifications"
  FOR EACH ROW EXECUTE FUNCTION educore_attendance_no_delete();
CREATE TRIGGER attendance_alerts_no_delete BEFORE DELETE ON "attendance_alerts"
  FOR EACH ROW EXECUTE FUNCTION educore_attendance_no_delete();
CREATE TRIGGER attendance_corrections_append_only BEFORE UPDATE OR DELETE ON "attendance_corrections"
  FOR EACH ROW EXECUTE FUNCTION educore_attendance_no_delete();

CREATE FUNCTION educore_justification_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'Un justificatif traité ne peut plus être modifié.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER absence_justifications_guard BEFORE UPDATE ON "absence_justifications"
  FOR EACH ROW EXECUTE FUNCTION educore_justification_guard();

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['attendance_settings', 'attendance_sessions', 'attendance_records',
                           'attendance_corrections', 'attendance_qr_scans', 'absence_justifications',
                           'attendance_thresholds', 'attendance_alerts']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

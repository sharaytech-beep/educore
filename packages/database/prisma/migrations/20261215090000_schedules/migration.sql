-- CreateEnum
CREATE TYPE "ScheduleSessionStatus" AS ENUM ('planned', 'done', 'cancelled');

-- CreateTable
CREATE TABLE "schedules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "academic_period_id" UUID,
    "name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_series" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "room_id" UUID,
    "weekday" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "from_date" DATE NOT NULL,
    "until_date" DATE NOT NULL,
    "interval" INTEGER NOT NULL DEFAULT 1,
    "ended_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "schedule_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "schedule_id" UUID NOT NULL,
    "series_id" UUID,
    "assignment_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "room_id" UUID,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "ScheduleSessionStatus" NOT NULL DEFAULT 'planned',
    "is_exception" BOOLEAN NOT NULL DEFAULT false,
    "topic" TEXT,
    "cancel_reason" TEXT,
    "override_reason" TEXT,
    "warnings" JSONB,
    "completed_at" TIMESTAMPTZ(3),
    "completed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "schedule_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "notes" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "room_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "schedules_institution_id_idx" ON "schedules"("institution_id");

-- CreateIndex
CREATE INDEX "schedules_class_id_idx" ON "schedules"("class_id");

-- CreateIndex
CREATE INDEX "schedule_series_institution_id_idx" ON "schedule_series"("institution_id");

-- CreateIndex
CREATE INDEX "schedule_series_schedule_id_idx" ON "schedule_series"("schedule_id");

-- CreateIndex
CREATE INDEX "schedule_sessions_institution_id_starts_at_idx" ON "schedule_sessions"("institution_id", "starts_at");

-- CreateIndex
CREATE INDEX "schedule_sessions_schedule_id_starts_at_idx" ON "schedule_sessions"("schedule_id", "starts_at");

-- CreateIndex
CREATE INDEX "schedule_sessions_teacher_id_starts_at_idx" ON "schedule_sessions"("teacher_id", "starts_at");

-- CreateIndex
CREATE INDEX "schedule_sessions_class_id_starts_at_idx" ON "schedule_sessions"("class_id", "starts_at");

-- CreateIndex
CREATE INDEX "schedule_sessions_room_id_starts_at_idx" ON "schedule_sessions"("room_id", "starts_at");

-- CreateIndex
CREATE INDEX "room_bookings_institution_id_idx" ON "room_bookings"("institution_id");

-- CreateIndex
CREATE INDEX "room_bookings_room_id_starts_at_idx" ON "room_bookings"("room_id", "starts_at");

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_academic_period_id_fkey" FOREIGN KEY ("academic_period_id") REFERENCES "academic_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_series" ADD CONSTRAINT "schedule_series_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_series" ADD CONSTRAINT "schedule_series_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_series" ADD CONSTRAINT "schedule_series_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "teaching_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_series" ADD CONSTRAINT "schedule_series_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "schedule_series"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "teaching_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_bookings" ADD CONSTRAINT "room_bookings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_bookings" ADD CONSTRAINT "room_bookings_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Règles du module 10 garanties par PostgreSQL ───────────────────────────────

ALTER TABLE "schedules" ADD CONSTRAINT "schedules_dates_check" CHECK ("end_date" >= "start_date");
CREATE UNIQUE INDEX "schedules_class_period_unique" ON "schedules" ("class_id", COALESCE("academic_period_id", '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE "archived_at" IS NULL;

ALTER TABLE "schedule_series" ADD CONSTRAINT "schedule_series_rule_check"
  CHECK ("weekday" BETWEEN 1 AND 7 AND "interval" BETWEEN 1 AND 4 AND "until_date" >= "from_date"
         AND "start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         AND "start_time" < "end_time");

ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_range_check"
  CHECK ("ends_at" > "starts_at" AND "ends_at" - "starts_at" <= interval '12 hours');
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_cancel_check"
  CHECK ("status" <> 'cancelled' OR "cancel_reason" IS NOT NULL);
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_done_check"
  CHECK (("status" = 'done') = ("completed_at" IS NOT NULL));

-- Dernier rempart contre les doubles réservations (le service les détecte avant, avec un message clair) :
-- une salle, un enseignant ou une classe n'a jamais deux séances actives qui se chevauchent.
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_room_overlap"
  EXCLUDE USING gist ("room_id" WITH =, tstzrange("starts_at", "ends_at") WITH &&)
  WHERE ("status" <> 'cancelled' AND "room_id" IS NOT NULL);
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_teacher_overlap"
  EXCLUDE USING gist ("teacher_id" WITH =, tstzrange("starts_at", "ends_at") WITH &&)
  WHERE ("status" <> 'cancelled');
ALTER TABLE "schedule_sessions" ADD CONSTRAINT "schedule_sessions_class_overlap"
  EXCLUDE USING gist ("class_id" WITH =, tstzrange("starts_at", "ends_at") WITH &&)
  WHERE ("status" <> 'cancelled');

-- Une séance faite ou annulée est figée (seul son sujet peut encore être complété) ; jamais supprimée.
CREATE FUNCTION educore_schedule_session_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Une séance ne peut pas être supprimée : annulez-la.';
  END IF;
  IF OLD.status <> 'planned' AND
     (NEW.assignment_id, NEW.teacher_id, NEW.class_id, NEW.room_id, NEW.starts_at, NEW.ends_at, NEW.status,
      NEW.cancel_reason, NEW.completed_at)
     IS DISTINCT FROM
     (OLD.assignment_id, OLD.teacher_id, OLD.class_id, OLD.room_id, OLD.starts_at, OLD.ends_at, OLD.status,
      OLD.cancel_reason, OLD.completed_at) THEN
    RAISE EXCEPTION 'Une séance faite ou annulée ne peut plus être modifiée.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER schedule_sessions_guard BEFORE UPDATE OR DELETE ON "schedule_sessions"
  FOR EACH ROW EXECUTE FUNCTION educore_schedule_session_guard();

ALTER TABLE "room_bookings" ADD CONSTRAINT "room_bookings_range_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "room_bookings" ADD CONSTRAINT "room_bookings_cancel_check"
  CHECK ("cancelled_at" IS NULL OR "cancel_reason" IS NOT NULL);
ALTER TABLE "room_bookings" ADD CONSTRAINT "room_bookings_overlap"
  EXCLUDE USING gist ("room_id" WITH =, tstzrange("starts_at", "ends_at") WITH &&)
  WHERE ("cancelled_at" IS NULL);

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['schedules', 'schedule_series', 'schedule_sessions', 'room_bookings']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

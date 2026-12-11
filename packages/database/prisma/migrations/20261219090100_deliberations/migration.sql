-- Module 13 : délibérations (étapes du PRD §8.5), jury, résultats verrouillés après validation officielle,
-- historique des décisions et des étapes (ajout seul), réglages (mentions, appréciations, cas limites).

-- CreateEnum
CREATE TYPE "DeliberationKind" AS ENUM ('period', 'year');

-- CreateEnum
CREATE TYPE "DeliberationStatus" AS ENUM ('entry', 'verification', 'entry_closed', 'computed', 'prepared', 'jury', 'decided', 'validated', 'published');

-- CreateEnum
CREATE TYPE "DeliberationDecision" AS ENUM ('pending', 'admitted', 'conditional', 'retake', 'adjourned', 'repeat');

-- CreateTable
CREATE TABLE "deliberation_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "mentions" JSONB NOT NULL,
    "borderline_margin" DECIMAL(5,2) NOT NULL DEFAULT 0.5,
    "retake_enabled" BOOLEAN NOT NULL DEFAULT true,
    "appreciations" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "deliberation_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliberations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "kind" "DeliberationKind" NOT NULL,
    "period_index" INTEGER,
    "session" "ExamSessionKind" NOT NULL DEFAULT 'normal',
    "title" TEXT NOT NULL,
    "status" "DeliberationStatus" NOT NULL DEFAULT 'entry',
    "meeting_at" TIMESTAMPTZ(3),
    "location" TEXT,
    "grading_rule_id" UUID,
    "rule_version" INTEGER,
    "computed_at" TIMESTAMPTZ(3),
    "stats" JSONB,
    "validated_at" TIMESTAMPTZ(3),
    "validated_by_id" UUID,
    "published_at" TIMESTAMPTZ(3),
    "published_by_id" UUID,
    "reopen_count" INTEGER NOT NULL DEFAULT 0,
    "minutes_document_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "deliberations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliberation_jury_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "deliberation_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "teacher_id" UUID,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliberation_jury_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliberation_results" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "deliberation_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "average" DECIMAL(7,3),
    "credits" INTEGER NOT NULL DEFAULT 0,
    "credits_earned" INTEGER NOT NULL DEFAULT 0,
    "rank" INTEGER,
    "engine_status" TEXT NOT NULL,
    "borderline" BOOLEAN NOT NULL DEFAULT false,
    "proposed_decision" "DeliberationDecision" NOT NULL,
    "proposed_mention" TEXT,
    "decision" "DeliberationDecision" NOT NULL,
    "mention" TEXT,
    "jury_points" DECIMAL(5,2),
    "final_average" DECIMAL(7,3),
    "jury_note" TEXT,
    "appreciation" TEXT,
    "observation" TEXT,
    "absences" INTEGER,
    "details" JSONB NOT NULL,
    "locked_at" TIMESTAMPTZ(3),
    "bulletin_document_id" UUID,
    "transcript_document_id" UUID,
    "attestation_document_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "deliberation_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliberation_result_changes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "result_id" UUID NOT NULL,
    "before_decision" "DeliberationDecision" NOT NULL,
    "after_decision" "DeliberationDecision" NOT NULL,
    "before_mention" TEXT,
    "after_mention" TEXT,
    "before_points" DECIMAL(5,2),
    "after_points" DECIMAL(5,2),
    "reason" TEXT NOT NULL,
    "changed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliberation_result_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliberation_transitions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "deliberation_id" UUID NOT NULL,
    "from_status" "DeliberationStatus" NOT NULL,
    "to_status" "DeliberationStatus" NOT NULL,
    "reason" TEXT,
    "by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliberation_transitions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "deliberation_settings_institution_id_key" ON "deliberation_settings"("institution_id");

-- CreateIndex
CREATE INDEX "deliberations_institution_id_idx" ON "deliberations"("institution_id");

-- CreateIndex
CREATE INDEX "deliberations_class_id_idx" ON "deliberations"("class_id");

-- CreateIndex
CREATE INDEX "deliberations_academic_year_id_idx" ON "deliberations"("academic_year_id");

-- CreateIndex
CREATE INDEX "deliberation_jury_members_institution_id_idx" ON "deliberation_jury_members"("institution_id");

-- CreateIndex
CREATE INDEX "deliberation_jury_members_deliberation_id_idx" ON "deliberation_jury_members"("deliberation_id");

-- CreateIndex
CREATE INDEX "deliberation_results_institution_id_idx" ON "deliberation_results"("institution_id");

-- CreateIndex
CREATE INDEX "deliberation_results_student_id_idx" ON "deliberation_results"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "deliberation_results_deliberation_id_student_id_key" ON "deliberation_results"("deliberation_id", "student_id");

-- CreateIndex
CREATE INDEX "deliberation_result_changes_institution_id_idx" ON "deliberation_result_changes"("institution_id");

-- CreateIndex
CREATE INDEX "deliberation_result_changes_result_id_idx" ON "deliberation_result_changes"("result_id");

-- CreateIndex
CREATE INDEX "deliberation_transitions_institution_id_idx" ON "deliberation_transitions"("institution_id");

-- CreateIndex
CREATE INDEX "deliberation_transitions_deliberation_id_idx" ON "deliberation_transitions"("deliberation_id");

-- AddForeignKey
ALTER TABLE "deliberation_settings" ADD CONSTRAINT "deliberation_settings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_jury_members" ADD CONSTRAINT "deliberation_jury_members_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_jury_members" ADD CONSTRAINT "deliberation_jury_members_deliberation_id_fkey" FOREIGN KEY ("deliberation_id") REFERENCES "deliberations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_results" ADD CONSTRAINT "deliberation_results_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_results" ADD CONSTRAINT "deliberation_results_deliberation_id_fkey" FOREIGN KEY ("deliberation_id") REFERENCES "deliberations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_results" ADD CONSTRAINT "deliberation_results_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_result_changes" ADD CONSTRAINT "deliberation_result_changes_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_result_changes" ADD CONSTRAINT "deliberation_result_changes_result_id_fkey" FOREIGN KEY ("result_id") REFERENCES "deliberation_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_transitions" ADD CONSTRAINT "deliberation_transitions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliberation_transitions" ADD CONSTRAINT "deliberation_transitions_deliberation_id_fkey" FOREIGN KEY ("deliberation_id") REFERENCES "deliberations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Contraintes ────────────────────────────────────────────────────────────────
-- Une seule délibération vivante par classe, portée et session.
CREATE UNIQUE INDEX "deliberations_live_key" ON "deliberations"
  ("class_id", "kind", coalesce("period_index", 0), "session") WHERE "deleted_at" IS NULL;

ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_period_check"
  CHECK ((kind = 'period') = (period_index IS NOT NULL) AND (period_index IS NULL OR period_index BETWEEN 1 AND 12));
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_validated_check"
  CHECK (status NOT IN ('validated', 'published') OR validated_at IS NOT NULL);
ALTER TABLE "deliberations" ADD CONSTRAINT "deliberations_published_check"
  CHECK ((status = 'published') = (published_at IS NOT NULL));
ALTER TABLE "deliberation_settings" ADD CONSTRAINT "deliberation_settings_margin_check"
  CHECK (borderline_margin >= 0);
ALTER TABLE "deliberation_jury_members" ADD CONSTRAINT "deliberation_jury_members_role_check"
  CHECK (role IN ('president', 'member', 'secretary'));
ALTER TABLE "deliberation_results" ADD CONSTRAINT "deliberation_results_points_check"
  CHECK (jury_points IS NULL OR jury_points > 0);
ALTER TABLE "deliberation_results" ADD CONSTRAINT "deliberation_results_credits_check"
  CHECK (credits >= 0 AND credits_earned BETWEEN 0 AND credits);
ALTER TABLE "deliberation_results" ADD CONSTRAINT "deliberation_results_jury_note_check"
  CHECK ((decision = proposed_decision AND jury_points IS NULL) OR jury_note IS NOT NULL);

-- ─── Verrouillage des résultats validés ─────────────────────────────────────────
-- Un résultat verrouillé ne change plus (seuls les liens vers les documents émis sont mis à jour), sauf dans la
-- transaction d'une réouverture exceptionnelle (`set_config('educore.deliberation_reopen', 'on', true)`).
CREATE FUNCTION educore_deliberation_result_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.locked_at IS NOT NULL THEN
      RAISE EXCEPTION 'Résultat validé : il ne peut pas être supprimé.';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.locked_at IS NOT NULL
     AND coalesce(current_setting('educore.deliberation_reopen', true), '') <> 'on'
     AND (NEW.average, NEW.credits, NEW.credits_earned, NEW.rank, NEW.engine_status, NEW.borderline,
          NEW.proposed_decision, NEW.proposed_mention, NEW.decision, NEW.mention, NEW.jury_points,
          NEW.final_average, NEW.jury_note, NEW.appreciation, NEW.observation, NEW.absences, NEW.details,
          NEW.locked_at, NEW.student_id, NEW.deliberation_id)
         IS DISTINCT FROM
         (OLD.average, OLD.credits, OLD.credits_earned, OLD.rank, OLD.engine_status, OLD.borderline,
          OLD.proposed_decision, OLD.proposed_mention, OLD.decision, OLD.mention, OLD.jury_points,
          OLD.final_average, OLD.jury_note, OLD.appreciation, OLD.observation, OLD.absences, OLD.details,
          OLD.locked_at, OLD.student_id, OLD.deliberation_id) THEN
    RAISE EXCEPTION 'Résultat validé et verrouillé : seule une réouverture exceptionnelle permet de le modifier.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER deliberation_results_guard BEFORE UPDATE OR DELETE ON "deliberation_results"
  FOR EACH ROW EXECUTE FUNCTION educore_deliberation_result_guard();

-- Historiques : ajout seul (fonction du module 06).
CREATE TRIGGER deliberation_result_changes_append_only BEFORE UPDATE OR DELETE ON "deliberation_result_changes"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();
CREATE TRIGGER deliberation_transitions_append_only BEFORE UPDATE OR DELETE ON "deliberation_transitions"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['deliberation_settings', 'deliberations', 'deliberation_jury_members', 'deliberation_results', 'deliberation_result_changes', 'deliberation_transitions']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

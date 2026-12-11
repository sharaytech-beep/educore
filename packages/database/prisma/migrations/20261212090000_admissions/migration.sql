-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('draft', 'published', 'closed', 'archived');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('draft', 'submitted', 'pending_payment', 'under_review', 'incomplete', 'shortlisted', 'accepted', 'refused', 'waitlisted', 'cancelled');

-- CreateEnum
CREATE TYPE "AdmissionDecisionKind" AS ENUM ('accepted', 'refused', 'waitlisted');

-- CreateEnum
CREATE TYPE "ApplicationDocumentStatus" AS ENUM ('pending', 'accepted', 'rejected');

-- CreateTable
CREATE TABLE "domain_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "actor_user_id" UUID,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_until" TIMESTAMPTZ(3),
    "last_error" TEXT,

    CONSTRAINT "domain_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "domain_event_deliveries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "consumer" TEXT NOT NULL,
    "processed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "domain_event_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "conditions" TEXT,
    "opens_on" DATE NOT NULL,
    "closes_on" DATE NOT NULL,
    "application_fee" BIGINT NOT NULL DEFAULT 0,
    "criteria" JSONB NOT NULL DEFAULT '[]',
    "status" "CampaignStatus" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "admission_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_campaign_programs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "level_id" UUID,
    "capacity" INTEGER,

    CONSTRAINT "admission_campaign_programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "required_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "program_id" UUID,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "accepted_formats" TEXT[],
    "max_size_mb" INTEGER NOT NULL DEFAULT 5,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "required_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "campaign_id" UUID NOT NULL,
    "applicant_user_id" UUID NOT NULL,
    "number" TEXT,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'draft',
    "program_id" UUID,
    "level_id" UUID,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "birth_date" DATE,
    "birth_place" TEXT,
    "sex" TEXT,
    "nationality" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT NOT NULL,
    "last_diploma" TEXT,
    "diploma_year" INTEGER,
    "previous_school" TEXT,
    "diploma_series" TEXT,
    "diploma_average" DECIMAL(5,2),
    "motivation" TEXT,
    "fee_amount" BIGINT NOT NULL DEFAULT 0,
    "fee_paid_at" TIMESTAMPTZ(3),
    "fee_reference" TEXT,
    "fee_confirmed_by_id" UUID,
    "submitted_at" TIMESTAMPTZ(3),
    "converted_at" TIMESTAMPTZ(3),
    "converted_by_id" UUID,
    "student_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "from_status" "ApplicationStatus",
    "to_status" "ApplicationStatus" NOT NULL,
    "reason" TEXT,
    "visible_to_applicant" BOOLEAN NOT NULL DEFAULT true,
    "actor_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "required_document_id" UUID,
    "label" TEXT NOT NULL,
    "file_id" UUID NOT NULL,
    "status" "ApplicationDocumentStatus" NOT NULL DEFAULT 'pending',
    "comment" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "application_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "reviewer_user_id" UUID NOT NULL,
    "assigned_by_id" UUID,
    "scores" JSONB NOT NULL DEFAULT '{}',
    "total" DECIMAL(7,2),
    "recommendation" "AdmissionDecisionKind",
    "comment" TEXT,
    "submitted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "application_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admission_decisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "decision" "AdmissionDecisionKind" NOT NULL,
    "reason" TEXT,
    "proposed_by_id" UUID,
    "proposed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validated_by_id" UUID,
    "validated_at" TIMESTAMPTZ(3),
    "superseded_at" TIMESTAMPTZ(3),

    CONSTRAINT "admission_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "domain_events_institution_id_idx" ON "domain_events"("institution_id");

-- CreateIndex
CREATE INDEX "domain_events_processed_at_next_attempt_at_idx" ON "domain_events"("processed_at", "next_attempt_at");

-- CreateIndex
CREATE INDEX "domain_event_deliveries_institution_id_idx" ON "domain_event_deliveries"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "domain_event_deliveries_event_id_consumer_key" ON "domain_event_deliveries"("event_id", "consumer");

-- CreateIndex
CREATE INDEX "admission_campaigns_institution_id_idx" ON "admission_campaigns"("institution_id");

-- CreateIndex
CREATE INDEX "admission_campaign_programs_institution_id_idx" ON "admission_campaign_programs"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "admission_campaign_programs_campaign_id_program_id_key" ON "admission_campaign_programs"("campaign_id", "program_id");

-- CreateIndex
CREATE INDEX "required_documents_institution_id_idx" ON "required_documents"("institution_id");

-- CreateIndex
CREATE INDEX "applications_institution_id_idx" ON "applications"("institution_id");

-- CreateIndex
CREATE INDEX "applications_campaign_id_status_idx" ON "applications"("campaign_id", "status");

-- CreateIndex
CREATE INDEX "application_status_history_institution_id_idx" ON "application_status_history"("institution_id");

-- CreateIndex
CREATE INDEX "application_status_history_application_id_idx" ON "application_status_history"("application_id");

-- CreateIndex
CREATE INDEX "application_documents_institution_id_idx" ON "application_documents"("institution_id");

-- CreateIndex
CREATE INDEX "application_documents_application_id_idx" ON "application_documents"("application_id");

-- CreateIndex
CREATE INDEX "application_reviews_institution_id_idx" ON "application_reviews"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "application_reviews_application_id_reviewer_user_id_key" ON "application_reviews"("application_id", "reviewer_user_id");

-- CreateIndex
CREATE INDEX "admission_decisions_institution_id_idx" ON "admission_decisions"("institution_id");

-- CreateIndex
CREATE INDEX "admission_decisions_application_id_idx" ON "admission_decisions"("application_id");

-- AddForeignKey
ALTER TABLE "domain_events" ADD CONSTRAINT "domain_events_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "domain_event_deliveries" ADD CONSTRAINT "domain_event_deliveries_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "domain_event_deliveries" ADD CONSTRAINT "domain_event_deliveries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "domain_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_campaigns" ADD CONSTRAINT "admission_campaigns_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_campaigns" ADD CONSTRAINT "admission_campaigns_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_campaign_programs" ADD CONSTRAINT "admission_campaign_programs_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_campaign_programs" ADD CONSTRAINT "admission_campaign_programs_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "admission_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_campaign_programs" ADD CONSTRAINT "admission_campaign_programs_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_campaign_programs" ADD CONSTRAINT "admission_campaign_programs_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "admission_campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_status_history" ADD CONSTRAINT "application_status_history_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_status_history" ADD CONSTRAINT "application_status_history_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_documents" ADD CONSTRAINT "application_documents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_documents" ADD CONSTRAINT "application_documents_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_documents" ADD CONSTRAINT "application_documents_required_document_id_fkey" FOREIGN KEY ("required_document_id") REFERENCES "required_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_reviews" ADD CONSTRAINT "application_reviews_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_reviews" ADD CONSTRAINT "application_reviews_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_decisions" ADD CONSTRAINT "admission_decisions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admission_decisions" ADD CONSTRAINT "admission_decisions_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes métier ─────────────────────────────────────────────────────────
ALTER TABLE "admission_campaigns"
  ADD CONSTRAINT "admission_campaigns_dates_check" CHECK ("closes_on" >= "opens_on"),
  ADD CONSTRAINT "admission_campaigns_fee_check" CHECK ("application_fee" >= 0);
ALTER TABLE "admission_campaign_programs"
  ADD CONSTRAINT "admission_campaign_programs_capacity_check" CHECK ("capacity" IS NULL OR "capacity" > 0);
ALTER TABLE "required_documents"
  ADD CONSTRAINT "required_documents_size_check" CHECK ("max_size_mb" BETWEEN 1 AND 20),
  ADD CONSTRAINT "required_documents_formats_check" CHECK (cardinality("accepted_formats") >= 1);
ALTER TABLE "applications"
  ADD CONSTRAINT "applications_fee_check" CHECK ("fee_amount" >= 0),
  ADD CONSTRAINT "applications_average_check" CHECK ("diploma_average" IS NULL OR "diploma_average" >= 0);

-- Code de pièce unique par formation (ou pour toutes les formations), sans tenir compte de la casse.
CREATE UNIQUE INDEX "required_documents_code_unique" ON "required_documents"
  ("institution_id", COALESCE("program_id", '00000000-0000-0000-0000-000000000000'::uuid), lower("code"))
  WHERE "deleted_at" IS NULL;
-- Un numéro de dossier unique par établissement.
CREATE UNIQUE INDEX "applications_number_unique" ON "applications" ("institution_id", "number")
  WHERE "number" IS NOT NULL;
-- Une seule candidature en cours par candidat et par campagne.
CREATE UNIQUE INDEX "applications_one_active_per_campaign" ON "applications" ("campaign_id", "applicant_user_id")
  WHERE "status" <> 'cancelled' AND "deleted_at" IS NULL;
-- Conversion en étudiant : une seule fois (idempotence, garantie aussi par la base).
CREATE UNIQUE INDEX "applications_student_unique" ON "applications" ("student_id") WHERE "student_id" IS NOT NULL;
-- Une seule décision en cours (non remplacée) par candidature.
CREATE UNIQUE INDEX "admission_decisions_current_unique" ON "admission_decisions" ("application_id")
  WHERE "superseded_at" IS NULL;

-- L'historique des statuts ne se modifie ni ne se supprime.
CREATE FUNCTION educore_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%: historique en ajout seul', TG_TABLE_NAME;
END
$$;
CREATE TRIGGER application_status_history_append_only BEFORE UPDATE OR DELETE ON "application_status_history"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();
CREATE TRIGGER domain_event_deliveries_append_only BEFORE UPDATE OR DELETE ON "domain_event_deliveries"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();

-- ─── Distribution des événements (D-09) ─────────────────────────────────────────
-- Le distributeur réserve des événements de tous les établissements : fonction SECURITY DEFINER limitée à la
-- réservation (verrou temporaire, tentative comptée) ; le traitement se fait ensuite dans le contexte de
-- l'établissement de l'événement, soumis à la RLS.
CREATE FUNCTION educore_claim_domain_events(p_limit integer, p_lock_seconds integer)
  RETURNS TABLE (id uuid, institution_id uuid, type text, payload jsonb, actor_user_id uuid,
                 occurred_at timestamptz, attempts integer)
  LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public
  AS $$
    UPDATE domain_events e
       SET locked_until = now() + make_interval(secs => p_lock_seconds),
           attempts = e.attempts + 1
     WHERE e.id IN (
       SELECT d.id FROM domain_events d
        WHERE d.processed_at IS NULL
          AND d.next_attempt_at <= now()
          AND (d.locked_until IS NULL OR d.locked_until < now())
        ORDER BY d.occurred_at
        LIMIT p_limit
        FOR UPDATE SKIP LOCKED)
    RETURNING e.id, e.institution_id, e.type, e.payload, e.actor_user_id, e.occurred_at, e.attempts
  $$;

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['domain_events', 'domain_event_deliveries', 'admission_campaigns',
                           'admission_campaign_programs', 'required_documents', 'applications',
                           'application_status_history', 'application_documents', 'application_reviews',
                           'admission_decisions']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

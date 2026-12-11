-- CreateEnum
CREATE TYPE "DocumentRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- CreateTable
CREATE TABLE "document_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "css" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "document_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "generated_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "template_key" TEXT NOT NULL,
    "template_version" INTEGER,
    "title" TEXT NOT NULL,
    "student_id" UUID,
    "holder_name" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "file_id" UUID NOT NULL,
    "sha256" TEXT NOT NULL,
    "verification_code" TEXT NOT NULL,
    "issued_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_until" DATE,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_by_id" UUID,
    "revoke_reason" TEXT,
    "batch_id" UUID,
    "created_by_id" UUID,

    CONSTRAINT "generated_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "template_key" TEXT NOT NULL,
    "purpose" TEXT,
    "copies" INTEGER NOT NULL DEFAULT 1,
    "status" "DocumentRequestStatus" NOT NULL DEFAULT 'pending',
    "requested_by_id" UUID,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_note" TEXT,
    "document_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "document_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "document_templates_institution_id_idx" ON "document_templates"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_templates_institution_id_key_key" ON "document_templates"("institution_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "generated_documents_verification_code_key" ON "generated_documents"("verification_code");

-- CreateIndex
CREATE INDEX "generated_documents_institution_id_issued_at_idx" ON "generated_documents"("institution_id", "issued_at");

-- CreateIndex
CREATE INDEX "generated_documents_student_id_idx" ON "generated_documents"("student_id");

-- CreateIndex
CREATE INDEX "generated_documents_batch_id_idx" ON "generated_documents"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "generated_documents_institution_id_number_key" ON "generated_documents"("institution_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "document_requests_document_id_key" ON "document_requests"("document_id");

-- CreateIndex
CREATE INDEX "document_requests_institution_id_status_idx" ON "document_requests"("institution_id", "status");

-- CreateIndex
CREATE INDEX "document_requests_student_id_idx" ON "document_requests"("student_id");

-- AddForeignKey
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_documents" ADD CONSTRAINT "generated_documents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "generated_documents" ADD CONSTRAINT "generated_documents_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_requests" ADD CONSTRAINT "document_requests_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_requests" ADD CONSTRAINT "document_requests_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_requests" ADD CONSTRAINT "document_requests_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "generated_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Règles du module 08 garanties par PostgreSQL ───────────────────────────────

ALTER TABLE "generated_documents" ADD CONSTRAINT "generated_documents_revoke_reason_check"
  CHECK ("revoked_at" IS NULL OR "revoke_reason" IS NOT NULL);
ALTER TABLE "generated_documents" ADD CONSTRAINT "generated_documents_sha256_check"
  CHECK ("sha256" ~ '^[0-9a-f]{64}$');
ALTER TABLE "document_requests" ADD CONSTRAINT "document_requests_copies_check"
  CHECK ("copies" BETWEEN 1 AND 10);

-- Un document émis n'est jamais supprimé ; seuls les champs de révocation peuvent changer, une seule fois.
CREATE FUNCTION educore_generated_document_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un document émis ne peut pas être supprimé : révoquez-le.';
  END IF;
  IF OLD.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Ce document est déjà révoqué.';
  END IF;
  IF (NEW.id, NEW.institution_id, NEW.number, NEW.template_key, NEW.template_version, NEW.title, NEW.student_id,
      NEW.holder_name, NEW.data, NEW.file_id, NEW.sha256, NEW.verification_code, NEW.issued_at, NEW.valid_until,
      NEW.batch_id, NEW.created_by_id)
     IS DISTINCT FROM
     (OLD.id, OLD.institution_id, OLD.number, OLD.template_key, OLD.template_version, OLD.title, OLD.student_id,
      OLD.holder_name, OLD.data, OLD.file_id, OLD.sha256, OLD.verification_code, OLD.issued_at, OLD.valid_until,
      OLD.batch_id, OLD.created_by_id) THEN
    RAISE EXCEPTION 'Les données d''un document émis sont figées.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER generated_documents_guard BEFORE UPDATE OR DELETE ON "generated_documents"
  FOR EACH ROW EXECUTE FUNCTION educore_generated_document_guard();

-- ─── Vérification publique (/verifier/<code>) ───────────────────────────────────
-- Seule information lue hors établissement : à quel établissement appartient un code. La lecture du document se
-- fait ensuite dans le contexte de cet établissement, soumise à la RLS.
CREATE FUNCTION educore_document_institution(p_code text)
  RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT d.institution_id FROM generated_documents d WHERE d.verification_code = p_code $$;

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['document_templates', 'generated_documents', 'document_requests']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

-- CreateEnum
CREATE TYPE "FeeCategory" AS ENUM ('application', 'registration', 'tuition', 'exam', 'internship', 'defense', 'diploma', 'other');

-- CreateEnum
CREATE TYPE "InvoiceKind" AS ENUM ('invoice', 'credit_note');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('draft', 'issued', 'partially_paid', 'paid', 'cancelled');

-- CreateEnum
CREATE TYPE "InvoiceSource" AS ENUM ('enrollment', 'manual', 'discount');

-- CreateEnum
CREATE TYPE "InvoiceLineKind" AS ENUM ('fee', 'discount', 'credit');

-- CreateEnum
CREATE TYPE "DiscountKind" AS ENUM ('scholarship', 'reduction', 'commercial', 'exemption', 'sponsorship');

-- CreateEnum
CREATE TYPE "DiscountMode" AS ENUM ('percent', 'amount');

-- CreateEnum
CREATE TYPE "DiscountStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- CreateEnum
CREATE TYPE "ThirdPartyKind" AS ENUM ('company', 'organization', 'government', 'other');

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "category" TEXT;

-- CreateTable
CREATE TABLE "finance_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "discount_approval_threshold" BIGINT NOT NULL DEFAULT 100000,
    "auto_invoice" BOOLEAN NOT NULL DEFAULT true,
    "auto_issue" BOOLEAN NOT NULL DEFAULT true,
    "student_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "payment_term_days" INTEGER NOT NULL DEFAULT 30,
    "invoice_footer" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "finance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "FeeCategory" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "fee_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_structures" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "program_id" UUID,
    "level_id" UUID,
    "student_category" TEXT,
    "enrollment_types" "EnrollmentType"[] DEFAULT ARRAY[]::"EnrollmentType"[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "fee_structures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "structure_id" UUID NOT NULL,
    "fee_type_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "in_installments" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_installment_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "structure_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "steps" JSONB NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_installment_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "third_party_payers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "ThirdPartyKind" NOT NULL,
    "contact_name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "third_party_payers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "kind" "InvoiceKind" NOT NULL DEFAULT 'invoice',
    "number" TEXT,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'draft',
    "source" "InvoiceSource" NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID,
    "enrollment_id" UUID,
    "structure_id" UUID,
    "plan_name" TEXT,
    "third_party_id" UUID,
    "credited_invoice_id" UUID,
    "discount_id" UUID,
    "label" TEXT,
    "issue_date" DATE,
    "total" BIGINT NOT NULL DEFAULT 0,
    "paid_amount" BIGINT NOT NULL DEFAULT 0,
    "credited_amount" BIGINT NOT NULL DEFAULT 0,
    "notes" TEXT,
    "reason" TEXT,
    "cancel_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "issued_at" TIMESTAMPTZ(3),
    "issued_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "kind" "InvoiceLineKind" NOT NULL,
    "fee_type_id" UUID,
    "label" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_amount" BIGINT NOT NULL,
    "amount" BIGINT NOT NULL,
    "in_installments" BOOLEAN NOT NULL DEFAULT true,
    "discount_id" UUID,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_installments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "rank" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "amount" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_installments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "kind" "DiscountKind" NOT NULL,
    "student_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "fee_type_id" UUID,
    "mode" "DiscountMode" NOT NULL,
    "rate" INTEGER,
    "amount" BIGINT NOT NULL,
    "third_party_id" UUID,
    "label" TEXT NOT NULL,
    "justification" TEXT NOT NULL,
    "justification_file_id" UUID,
    "status" "DiscountStatus" NOT NULL DEFAULT 'pending',
    "requested_by_id" UUID,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_note" TEXT,
    "applied_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "discounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "finance_settings_institution_id_key" ON "finance_settings"("institution_id");

-- CreateIndex
CREATE INDEX "fee_types_institution_id_idx" ON "fee_types"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_types_institution_id_code_key" ON "fee_types"("institution_id", "code");

-- CreateIndex
CREATE INDEX "fee_structures_institution_id_idx" ON "fee_structures"("institution_id");

-- CreateIndex
CREATE INDEX "fee_structures_academic_year_id_idx" ON "fee_structures"("academic_year_id");

-- CreateIndex
CREATE INDEX "fee_items_institution_id_idx" ON "fee_items"("institution_id");

-- CreateIndex
CREATE INDEX "fee_items_structure_id_idx" ON "fee_items"("structure_id");

-- CreateIndex
CREATE INDEX "fee_installment_plans_institution_id_idx" ON "fee_installment_plans"("institution_id");

-- CreateIndex
CREATE INDEX "fee_installment_plans_structure_id_idx" ON "fee_installment_plans"("structure_id");

-- CreateIndex
CREATE INDEX "third_party_payers_institution_id_idx" ON "third_party_payers"("institution_id");

-- CreateIndex
CREATE INDEX "invoices_institution_id_idx" ON "invoices"("institution_id");

-- CreateIndex
CREATE INDEX "invoices_student_id_idx" ON "invoices"("student_id");

-- CreateIndex
CREATE INDEX "invoices_institution_id_status_idx" ON "invoices"("institution_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_institution_id_number_key" ON "invoices"("institution_id", "number");

-- CreateIndex
CREATE INDEX "invoice_lines_institution_id_idx" ON "invoice_lines"("institution_id");

-- CreateIndex
CREATE INDEX "invoice_lines_invoice_id_idx" ON "invoice_lines"("invoice_id");

-- CreateIndex
CREATE INDEX "invoice_installments_institution_id_idx" ON "invoice_installments"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_installments_invoice_id_rank_key" ON "invoice_installments"("invoice_id", "rank");

-- CreateIndex
CREATE INDEX "discounts_institution_id_idx" ON "discounts"("institution_id");

-- CreateIndex
CREATE INDEX "discounts_student_id_idx" ON "discounts"("student_id");

-- CreateIndex
CREATE INDEX "discounts_invoice_id_idx" ON "discounts"("invoice_id");

-- CreateIndex
CREATE INDEX "discounts_institution_id_status_idx" ON "discounts"("institution_id", "status");

-- AddForeignKey
ALTER TABLE "finance_settings" ADD CONSTRAINT "finance_settings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_types" ADD CONSTRAINT "fee_types_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_structures" ADD CONSTRAINT "fee_structures_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_items" ADD CONSTRAINT "fee_items_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_items" ADD CONSTRAINT "fee_items_structure_id_fkey" FOREIGN KEY ("structure_id") REFERENCES "fee_structures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_items" ADD CONSTRAINT "fee_items_fee_type_id_fkey" FOREIGN KEY ("fee_type_id") REFERENCES "fee_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_installment_plans" ADD CONSTRAINT "fee_installment_plans_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_installment_plans" ADD CONSTRAINT "fee_installment_plans_structure_id_fkey" FOREIGN KEY ("structure_id") REFERENCES "fee_structures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "third_party_payers" ADD CONSTRAINT "third_party_payers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "student_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_structure_id_fkey" FOREIGN KEY ("structure_id") REFERENCES "fee_structures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_third_party_id_fkey" FOREIGN KEY ("third_party_id") REFERENCES "third_party_payers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_credited_invoice_id_fkey" FOREIGN KEY ("credited_invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_discount_id_fkey" FOREIGN KEY ("discount_id") REFERENCES "discounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_fee_type_id_fkey" FOREIGN KEY ("fee_type_id") REFERENCES "fee_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_discount_id_fkey" FOREIGN KEY ("discount_id") REFERENCES "discounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_installments" ADD CONSTRAINT "invoice_installments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_installments" ADD CONSTRAINT "invoice_installments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_fee_type_id_fkey" FOREIGN KEY ("fee_type_id") REFERENCES "fee_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_third_party_id_fkey" FOREIGN KEY ("third_party_id") REFERENCES "third_party_payers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_justification_file_id_fkey" FOREIGN KEY ("justification_file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes ────────────────────────────────────────────────────────────────
ALTER TABLE "finance_settings" ADD CONSTRAINT "finance_settings_threshold_check"
  CHECK (discount_approval_threshold >= 0 AND payment_term_days BETWEEN 0 AND 365);
ALTER TABLE "fee_items" ADD CONSTRAINT "fee_items_amount_check" CHECK (amount > 0);

ALTER TABLE "invoices" ADD CONSTRAINT "invoices_amounts_check"
  CHECK (total >= 0 AND paid_amount >= 0 AND credited_amount >= 0 AND paid_amount + credited_amount <= total);
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_credit_note_check"
  CHECK ((kind = 'credit_note') = (credited_invoice_id IS NOT NULL)
     AND (kind = 'invoice' OR (reason IS NOT NULL AND paid_amount = 0 AND credited_amount = 0)));
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_number_check"
  CHECK ((status = 'draft') = (number IS NULL) AND (status = 'draft') = (issued_at IS NULL));
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_cancel_check"
  CHECK (status <> 'cancelled' OR cancel_reason IS NOT NULL);
-- Une seule facture automatique vivante par inscription (idempotence de la facturation à l'inscription).
CREATE UNIQUE INDEX "invoices_enrollment_auto_key" ON "invoices" ("enrollment_id")
  WHERE source = 'enrollment' AND kind = 'invoice' AND status <> 'cancelled';

ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_amount_check"
  CHECK (quantity > 0 AND unit_amount <> 0 AND amount = quantity * unit_amount
     AND (kind = 'discount') = (amount < 0));
ALTER TABLE "invoice_installments" ADD CONSTRAINT "invoice_installments_amount_check"
  CHECK (amount > 0 AND rank >= 1);

ALTER TABLE "discounts" ADD CONSTRAINT "discounts_amount_check"
  CHECK (amount > 0 AND (mode = 'percent') = (rate IS NOT NULL) AND (rate IS NULL OR rate BETWEEN 1 AND 10000));
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_third_party_check"
  CHECK ((kind = 'sponsorship') = (third_party_id IS NOT NULL));
ALTER TABLE "discounts" ADD CONSTRAINT "discounts_decision_check"
  CHECK (status = 'pending' OR decided_at IS NOT NULL);

-- ─── Factures : jamais supprimées, figées dès l'émission ────────────────────────
CREATE FUNCTION educore_invoice_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Une facture ne se supprime pas : annulez-la avec un motif.';
  END IF;
  IF OLD.status <> 'draft' THEN
    IF NEW.status = 'draft' THEN
      RAISE EXCEPTION 'Une facture émise ne redevient pas un brouillon.';
    END IF;
    IF (NEW.kind, NEW.number, NEW.source, NEW.student_id, NEW.academic_year_id, NEW.enrollment_id,
        NEW.structure_id, NEW.plan_name, NEW.third_party_id, NEW.credited_invoice_id, NEW.discount_id,
        NEW.label, NEW.issue_date, NEW.total, NEW.reason, NEW.issued_at)
       IS DISTINCT FROM
       (OLD.kind, OLD.number, OLD.source, OLD.student_id, OLD.academic_year_id, OLD.enrollment_id,
        OLD.structure_id, OLD.plan_name, OLD.third_party_id, OLD.credited_invoice_id, OLD.discount_id,
        OLD.label, OLD.issue_date, OLD.total, OLD.reason, OLD.issued_at) THEN
      RAISE EXCEPTION 'Facture émise : elle ne se modifie pas, établissez un avoir puis une nouvelle facture.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoices_guard BEFORE UPDATE OR DELETE ON "invoices"
  FOR EACH ROW EXECUTE FUNCTION educore_invoice_guard();

-- Lignes et échéances : modifiables seulement tant que la facture est un brouillon.
CREATE FUNCTION educore_invoice_child_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE parent_status "InvoiceStatus";
BEGIN
  SELECT status INTO parent_status FROM invoices
   WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.invoice_id ELSE NEW.invoice_id END;
  IF parent_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'Facture émise : ses lignes et ses échéances ne se modifient plus.';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.invoice_id <> OLD.invoice_id THEN
    RAISE EXCEPTION 'Une ligne ne change pas de facture.';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoice_lines_guard BEFORE INSERT OR UPDATE OR DELETE ON "invoice_lines"
  FOR EACH ROW EXECUTE FUNCTION educore_invoice_child_guard();
CREATE TRIGGER invoice_installments_guard BEFORE INSERT OR UPDATE OR DELETE ON "invoice_installments"
  FOR EACH ROW EXECUTE FUNCTION educore_invoice_child_guard();

-- Remises : jamais supprimées (on les annule ou on les rejette).
CREATE FUNCTION educore_discount_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Une remise ne se supprime pas : annulez-la ou rejetez-la avec un motif.';
END $$;
CREATE TRIGGER discounts_no_delete BEFORE DELETE ON "discounts"
  FOR EACH ROW EXECUTE FUNCTION educore_discount_guard();

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['finance_settings', 'fee_types', 'fee_structures', 'fee_items', 'fee_installment_plans',
    'third_party_payers', 'invoices', 'invoice_lines', 'invoice_installments', 'discounts']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

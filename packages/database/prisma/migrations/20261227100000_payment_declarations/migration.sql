-- D-91 : paiement Mobile Money déclaré par l'étudiant ou son tuteur avec la capture d'écran du transfert, vérifié
-- par le service financier, en attendant les paiements en ligne (clés Wave / Orange Money, question 6).

-- CreateEnum
CREATE TYPE "PaymentDeclarationStatus" AS ENUM ('pending', 'approved', 'rejected');

-- AlterEnum
ALTER TYPE "PaymentChannel" ADD VALUE 'declared';

-- AlterTable
ALTER TABLE "payment_methods" ADD COLUMN     "instructions" TEXT;

-- CreateTable
CREATE TABLE "payment_declarations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "method_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "paid_on" DATE NOT NULL,
    "transaction_reference" TEXT NOT NULL,
    "payer_phone" TEXT,
    "note" TEXT,
    "proof_file_id" UUID NOT NULL,
    "status" "PaymentDeclarationStatus" NOT NULL DEFAULT 'pending',
    "reject_reason" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "payment_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "payment_declarations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_declarations_payment_id_key" ON "payment_declarations"("payment_id");

-- CreateIndex
CREATE INDEX "payment_declarations_institution_id_status_created_at_idx" ON "payment_declarations"("institution_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "payment_declarations_student_id_idx" ON "payment_declarations"("student_id");

-- CreateIndex
CREATE INDEX "payment_declarations_invoice_id_idx" ON "payment_declarations"("invoice_id");

-- AddForeignKey
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_method_id_fkey" FOREIGN KEY ("method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_proof_file_id_fkey" FOREIGN KEY ("proof_file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Contraintes ─────────────────────────────────────────────────────────────
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_amount_check" CHECK ("amount" > 0);
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_reference_check"
  CHECK (length(btrim("transaction_reference")) > 0);
-- Validée : un paiement est lié ; refusée : un motif ; traitée : un auteur et une date.
ALTER TABLE "payment_declarations" ADD CONSTRAINT "payment_declarations_status_check"
  CHECK (("status" = 'approved') = ("payment_id" IS NOT NULL)
     AND ("status" = 'rejected') = ("reject_reason" IS NOT NULL)
     AND ("status" = 'pending') = ("reviewed_at" IS NULL));
-- Une même transaction ne se déclare qu'une fois par mode (hors déclarations refusées).
CREATE UNIQUE INDEX "payment_declarations_transaction_key" ON "payment_declarations"
  ("institution_id", "method_id", lower(btrim("transaction_reference")))
  WHERE "status" <> 'rejected';

-- ─── Isolation des établissements ────────────────────────────────────────────
ALTER TABLE "payment_declarations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "payment_declarations"
  USING (institution_id = educore_current_institution())
  WITH CHECK (institution_id = educore_current_institution());

-- CreateEnum
CREATE TYPE "PaymentMethodKind" AS ENUM ('cash', 'bank_transfer', 'check', 'wave', 'orange_money', 'free_money', 'other');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('valid', 'cancelled');

-- CreateEnum
CREATE TYPE "PaymentChannel" AS ENUM ('counter', 'online');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('pending', 'approved', 'paid', 'rejected', 'cancelled');

-- CreateEnum
CREATE TYPE "CashSessionStatus" AS ENUM ('open', 'closed');

-- CreateEnum
CREATE TYPE "CashTransactionKind" AS ENUM ('receipt', 'expense', 'refund', 'reversal');

-- CreateEnum
CREATE TYPE "PaymentIntentStatus" AS ENUM ('pending', 'succeeded', 'failed', 'expired');

-- CreateEnum
CREATE TYPE "ReminderKind" AS ENUM ('manual', 'automatic');

-- AlterTable
ALTER TABLE "finance_settings" ADD COLUMN     "receipt_footer" TEXT,
ADD COLUMN     "reminder_days" INTEGER[] DEFAULT ARRAY[7, 30]::INTEGER[],
ADD COLUMN     "reminders_enabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "kind" "PaymentMethodKind" NOT NULL,
    "label" TEXT NOT NULL,
    "requires_reference" BOOLEAN NOT NULL DEFAULT false,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "student_id" UUID NOT NULL,
    "method_id" UUID NOT NULL,
    "channel" "PaymentChannel" NOT NULL DEFAULT 'counter',
    "amount" BIGINT NOT NULL,
    "allocated_amount" BIGINT NOT NULL DEFAULT 0,
    "refunded_amount" BIGINT NOT NULL DEFAULT 0,
    "paid_on" DATE NOT NULL,
    "external_reference" TEXT,
    "payer_name" TEXT,
    "notes" TEXT,
    "status" "PaymentStatus" NOT NULL DEFAULT 'valid',
    "cancel_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancelled_by_id" UUID,
    "cash_session_id" UUID,
    "intent_id" UUID,
    "receipt_document_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'pending',
    "requested_by_id" UUID,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_note" TEXT,
    "method_id" UUID,
    "payout_reference" TEXT,
    "paid_at" TIMESTAMPTZ(3),
    "paid_by_id" UUID,
    "cash_session_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_registers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "campus_id" UUID,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "cash_registers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "register_id" UUID NOT NULL,
    "status" "CashSessionStatus" NOT NULL DEFAULT 'open',
    "opening_float" BIGINT NOT NULL,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opened_by_id" UUID NOT NULL,
    "expected_amount" BIGINT,
    "counted_amount" BIGINT,
    "difference" BIGINT,
    "closing_note" TEXT,
    "closed_at" TIMESTAMPTZ(3),
    "closed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cash_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_transactions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "kind" "CashTransactionKind" NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT,
    "payment_id" UUID,
    "refund_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "cash_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_intents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "invoice_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "status" "PaymentIntentStatus" NOT NULL DEFAULT 'pending',
    "provider_session_id" TEXT,
    "checkout_url" TEXT,
    "failure_reason" TEXT,
    "expires_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_provider_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_event_id" TEXT NOT NULL,
    "provider_transaction_id" TEXT,
    "event_type" TEXT NOT NULL,
    "intent_id" UUID,
    "payload" JSONB NOT NULL,
    "outcome" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_provider_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_reminders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "invoice_id" UUID,
    "installment_id" UUID,
    "kind" "ReminderKind" NOT NULL,
    "stage" INTEGER,
    "amount_due" BIGINT NOT NULL,
    "channels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_by_id" UUID,

    CONSTRAINT "payment_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overdue_notices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "installment_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "remaining" BIGINT NOT NULL,
    "detected_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "overdue_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_methods_institution_id_idx" ON "payment_methods"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_institution_id_label_key" ON "payment_methods"("institution_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "payments_intent_id_key" ON "payments"("intent_id");

-- CreateIndex
CREATE INDEX "payments_institution_id_idx" ON "payments"("institution_id");

-- CreateIndex
CREATE INDEX "payments_student_id_idx" ON "payments"("student_id");

-- CreateIndex
CREATE INDEX "payments_institution_id_paid_on_idx" ON "payments"("institution_id", "paid_on");

-- CreateIndex
CREATE UNIQUE INDEX "payments_institution_id_reference_key" ON "payments"("institution_id", "reference");

-- CreateIndex
CREATE INDEX "payment_allocations_institution_id_idx" ON "payment_allocations"("institution_id");

-- CreateIndex
CREATE INDEX "payment_allocations_payment_id_idx" ON "payment_allocations"("payment_id");

-- CreateIndex
CREATE INDEX "payment_allocations_invoice_id_idx" ON "payment_allocations"("invoice_id");

-- CreateIndex
CREATE INDEX "refunds_institution_id_idx" ON "refunds"("institution_id");

-- CreateIndex
CREATE INDEX "refunds_student_id_idx" ON "refunds"("student_id");

-- CreateIndex
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");

-- CreateIndex
CREATE INDEX "refunds_institution_id_status_idx" ON "refunds"("institution_id", "status");

-- CreateIndex
CREATE INDEX "cash_registers_institution_id_idx" ON "cash_registers"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_registers_institution_id_name_key" ON "cash_registers"("institution_id", "name");

-- CreateIndex
CREATE INDEX "cash_sessions_institution_id_idx" ON "cash_sessions"("institution_id");

-- CreateIndex
CREATE INDEX "cash_sessions_register_id_idx" ON "cash_sessions"("register_id");

-- CreateIndex
CREATE INDEX "cash_transactions_institution_id_idx" ON "cash_transactions"("institution_id");

-- CreateIndex
CREATE INDEX "cash_transactions_session_id_idx" ON "cash_transactions"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "cash_transactions_institution_id_reference_key" ON "cash_transactions"("institution_id", "reference");

-- CreateIndex
CREATE INDEX "payment_intents_institution_id_idx" ON "payment_intents"("institution_id");

-- CreateIndex
CREATE INDEX "payment_intents_invoice_id_idx" ON "payment_intents"("invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_intents_provider_provider_session_id_key" ON "payment_intents"("provider", "provider_session_id");

-- CreateIndex
CREATE INDEX "payment_provider_events_institution_id_idx" ON "payment_provider_events"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_provider_events_provider_provider_event_id_key" ON "payment_provider_events"("provider", "provider_event_id");

-- CreateIndex
CREATE INDEX "payment_reminders_institution_id_idx" ON "payment_reminders"("institution_id");

-- CreateIndex
CREATE INDEX "payment_reminders_student_id_idx" ON "payment_reminders"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reminders_installment_id_stage_key" ON "payment_reminders"("installment_id", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "overdue_notices_installment_id_key" ON "overdue_notices"("installment_id");

-- CreateIndex
CREATE INDEX "overdue_notices_institution_id_idx" ON "overdue_notices"("institution_id");

-- AddForeignKey
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_id_fkey" FOREIGN KEY ("method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_cash_session_id_fkey" FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_method_id_fkey" FOREIGN KEY ("method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_cash_session_id_fkey" FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_registers" ADD CONSTRAINT "cash_registers_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_register_id_fkey" FOREIGN KEY ("register_id") REFERENCES "cash_registers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_provider_events" ADD CONSTRAINT "payment_provider_events_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_provider_events" ADD CONSTRAINT "payment_provider_events_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "invoice_installments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overdue_notices" ADD CONSTRAINT "overdue_notices_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overdue_notices" ADD CONSTRAINT "overdue_notices_installment_id_fkey" FOREIGN KEY ("installment_id") REFERENCES "invoice_installments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes métier (module 15) ─────────────────────────────────────────────
ALTER TABLE "finance_settings" ADD CONSTRAINT "finance_settings_reminder_days_check"
  CHECK (reminder_days IS NOT NULL AND 1 <= ALL (reminder_days) AND 365 >= ALL (reminder_days));

-- Un paiement n'est jamais affecté ni remboursé au-delà de son montant ; annulé, il ne garde aucune affectation.
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check"
  CHECK (amount > 0 AND allocated_amount >= 0 AND refunded_amount >= 0
         AND allocated_amount + refunded_amount <= amount);
ALTER TABLE "payments" ADD CONSTRAINT "payments_cancel_check"
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)
         AND (status <> 'cancelled' OR (cancel_reason IS NOT NULL AND allocated_amount = 0 AND refunded_amount = 0)));
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_amount_check" CHECK (amount <> 0);
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amount_check" CHECK (amount > 0);
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_status_check"
  CHECK ((status = 'pending') = (decided_at IS NULL) AND (status <> 'paid' OR paid_at IS NOT NULL));
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_amounts_check"
  CHECK (opening_float >= 0
         AND (status = 'open') = (closed_at IS NULL)
         AND (status = 'open' OR (counted_amount IS NOT NULL AND expected_amount IS NOT NULL
                                   AND difference = counted_amount - expected_amount AND counted_amount >= 0)));
CREATE UNIQUE INDEX "cash_sessions_open_register_key" ON "cash_sessions" ("register_id") WHERE status = 'open';
CREATE UNIQUE INDEX "cash_sessions_open_cashier_key" ON "cash_sessions" ("institution_id", "opened_by_id")
  WHERE status = 'open';
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_kind_check"
  CHECK ((kind = 'receipt' AND amount > 0 AND payment_id IS NOT NULL)
      OR (kind = 'expense' AND amount < 0 AND payment_id IS NULL AND refund_id IS NULL)
      OR (kind = 'refund' AND amount < 0 AND refund_id IS NOT NULL)
      OR (kind = 'reversal' AND amount < 0 AND payment_id IS NOT NULL));
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_amount_check" CHECK (amount > 0);
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_amount_check" CHECK (amount_due >= 0);

-- ─── Paiements : jamais supprimés, champs figés ─────────────────────────────────
CREATE FUNCTION educore_payment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un paiement ne se supprime pas : annulez-le avec un motif.';
  END IF;
  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Paiement annulé : il ne se modifie plus.';
  END IF;
  IF (NEW.reference, NEW.student_id, NEW.method_id, NEW.channel, NEW.amount, NEW.paid_on, NEW.external_reference,
      NEW.cash_session_id, NEW.intent_id, NEW.institution_id, NEW.created_at, NEW.created_by_id)
     IS DISTINCT FROM
     (OLD.reference, OLD.student_id, OLD.method_id, OLD.channel, OLD.amount, OLD.paid_on, OLD.external_reference,
      OLD.cash_session_id, OLD.intent_id, OLD.institution_id, OLD.created_at, OLD.created_by_id) THEN
    RAISE EXCEPTION 'Paiement enregistré : il ne se modifie pas, annulez-le avec un motif.';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER payments_guard BEFORE UPDATE OR DELETE ON "payments"
  FOR EACH ROW EXECUTE FUNCTION educore_payment_guard();

CREATE FUNCTION educore_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%: suppression interdite, utilisez une annulation motivée', TG_TABLE_NAME;
END
$$;
CREATE TRIGGER refunds_no_delete BEFORE DELETE ON "refunds"
  FOR EACH ROW EXECUTE FUNCTION educore_no_delete();
CREATE TRIGGER payment_intents_no_delete BEFORE DELETE ON "payment_intents"
  FOR EACH ROW EXECUTE FUNCTION educore_no_delete();
CREATE TRIGGER cash_registers_no_delete BEFORE DELETE ON "cash_registers"
  FOR EACH ROW EXECUTE FUNCTION educore_no_delete();

-- Session clôturée : figée.
CREATE FUNCTION educore_cash_session_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Une session de caisse ne se supprime pas.';
  END IF;
  IF OLD.status = 'closed' THEN
    RAISE EXCEPTION 'Caisse clôturée : la session ne se modifie plus.';
  END IF;
  IF (NEW.register_id, NEW.opening_float, NEW.opened_at, NEW.opened_by_id, NEW.institution_id)
     IS DISTINCT FROM (OLD.register_id, OLD.opening_float, OLD.opened_at, OLD.opened_by_id, OLD.institution_id) THEN
    RAISE EXCEPTION 'Ouverture de caisse : elle ne se modifie pas.';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER cash_sessions_guard BEFORE UPDATE OR DELETE ON "cash_sessions"
  FOR EACH ROW EXECUTE FUNCTION educore_cash_session_guard();

-- Un mouvement ne s'inscrit que dans une session ouverte.
CREATE FUNCTION educore_cash_transaction_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE session_status "CashSessionStatus";
BEGIN
  SELECT status INTO session_status FROM cash_sessions WHERE id = NEW.session_id;
  IF session_status IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'Caisse clôturée : aucun mouvement ne peut y être inscrit.';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER cash_transactions_open_session BEFORE INSERT ON "cash_transactions"
  FOR EACH ROW EXECUTE FUNCTION educore_cash_transaction_guard();

-- Historiques en ajout seul.
CREATE TRIGGER payment_allocations_append_only BEFORE UPDATE OR DELETE ON "payment_allocations"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();
CREATE TRIGGER cash_transactions_append_only BEFORE UPDATE OR DELETE ON "cash_transactions"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();
CREATE TRIGGER payment_provider_events_append_only BEFORE UPDATE OR DELETE ON "payment_provider_events"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();
CREATE TRIGGER payment_reminders_append_only BEFORE UPDATE OR DELETE ON "payment_reminders"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();
CREATE TRIGGER overdue_notices_append_only BEFORE UPDATE OR DELETE ON "overdue_notices"
  FOR EACH ROW EXECUTE FUNCTION educore_append_only();

-- ─── Accès contrôlés hors établissement ─────────────────────────────────────────
-- Notification d'un opérateur (webhook) : seule lecture hors établissement, l'établissement d'un paiement en ligne.
-- Le traitement se fait ensuite dans le contexte de cet établissement, soumis à la RLS.
CREATE FUNCTION educore_payment_intent_institution(p_intent_id uuid)
  RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT i.institution_id FROM payment_intents i WHERE i.id = p_intent_id $$;

-- Tâche quotidienne des retards : établissements ayant au moins une échéance passée sur une facture ouverte.
CREATE FUNCTION educore_finance_institutions_with_due(p_today date)
  RETURNS TABLE (institution_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$
    SELECT DISTINCT inv.institution_id FROM invoices inv
      JOIN invoice_installments ii ON ii.invoice_id = inv.id
     WHERE inv.status IN ('issued', 'partially_paid') AND ii.due_date < p_today
  $$;

-- ─── Isolation par établissement ────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['payment_methods', 'payments', 'payment_allocations', 'refunds', 'cash_registers',
    'cash_sessions', 'cash_transactions', 'payment_intents', 'payment_provider_events', 'payment_reminders',
    'overdue_notices']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

-- Module 19 : offres, abonnements et paiements d'abonnement (tables de plateforme, sans RLS : réservées au Super Admin).
-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('trial', 'active', 'expired', 'cancelled');


-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "monthly_price" INTEGER,
    "yearly_price" INTEGER,
    "max_students" INTEGER,
    "max_campuses" INTEGER,
    "max_users" INTEGER,
    "max_storage_mb" INTEGER,
    "modules" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_by_id" UUID,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'active',
    "starts_on" DATE NOT NULL,
    "ends_on" DATE,
    "extra_modules" TEXT[],
    "notes" TEXT,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paid_on" DATE NOT NULL,
    "method" TEXT NOT NULL,
    "external_ref" TEXT,
    "period_start" DATE,
    "period_end" DATE,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancel_reason" TEXT,
    "cancelled_by_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_code_key" ON "subscription_plans"("code");

-- CreateIndex
CREATE INDEX "subscriptions_institution_id_idx" ON "subscriptions"("institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_payments_reference_key" ON "subscription_payments"("reference");

-- CreateIndex
CREATE INDEX "subscription_payments_institution_id_idx" ON "subscription_payments"("institution_id");

-- CreateIndex
CREATE INDEX "subscription_payments_subscription_id_idx" ON "subscription_payments"("subscription_id");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Un seul abonnement en cours (essai ou actif) par établissement.
CREATE UNIQUE INDEX "subscriptions_one_current_per_institution"
  ON "subscriptions"("institution_id") WHERE "status" IN ('trial', 'active');

-- Montants en FCFA entiers et positifs ; limites positives.
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_amount_positive" CHECK ("amount" > 0);
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_limits_positive" CHECK (
  coalesce("max_students", 1) > 0 AND coalesce("max_campuses", 1) > 0 AND coalesce("max_users", 1) > 0
  AND coalesce("max_storage_mb", 1) > 0 AND coalesce("monthly_price", 0) >= 0 AND coalesce("yearly_price", 0) >= 0);

-- Volumes par établissement pour la console du Super Admin et les limites d'offre : des comptes, jamais de
-- contenu (PRD §3.1). SECURITY DEFINER : lit hors RLS, avec les droits du propriétaire.
CREATE FUNCTION educore_institution_usage(p_institution_id uuid DEFAULT NULL)
  RETURNS TABLE (institution_id uuid, students bigint, users bigint, campuses bigint, storage_bytes bigint)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$
    SELECT i.id,
      (SELECT count(*) FROM students s WHERE s.institution_id = i.id AND s.deleted_at IS NULL
         AND s.status IN ('pending', 'active', 'suspended')),
      (SELECT count(*) FROM user_institutions u WHERE u.institution_id = i.id AND u.status IN ('invited', 'active')),
      (SELECT count(*) FROM campuses c WHERE c.institution_id = i.id AND c.deleted_at IS NULL),
      (SELECT coalesce(sum(f.size_bytes), 0)::bigint FROM files f WHERE f.institution_id = i.id AND f.deleted_at IS NULL)
    FROM institutions i
    WHERE i.deleted_at IS NULL AND (p_institution_id IS NULL OR i.id = p_institution_id)
  $$;

-- Offres par défaut, administrables par le Super Admin. Prix non fixés (NULL) : c'est une décision commerciale.
INSERT INTO "subscription_plans" ("code", "name", "description", "max_students", "max_campuses", "max_users", "max_storage_mb", "modules", "sort_order", "updated_at") VALUES
  ('starter', 'Starter', 'Scolarité, pédagogie et portail étudiant pour un établissement d’un seul campus.', 500, 1, 20, 10240,
   ARRAY['admissions','students','academics','teachers','schedules','attendance','grades','documents','communication','student_portal'], 1, now()),
  ('pro', 'Pro', 'Starter, plus délibérations, finances, portails enseignant et parent, rapports.', 3000, 3, 100, 102400,
   ARRAY['admissions','students','academics','teachers','schedules','attendance','grades','deliberations','finance','documents','communication','student_portal','teacher_portal','guardian_portal','reporting'], 2, now()),
  ('enterprise', 'Enterprise', 'Tous les modules, sans limite.', NULL, NULL, NULL, NULL,
   ARRAY['admissions','students','academics','teachers','schedules','attendance','grades','deliberations','finance','internships','library','hr','facilities','communication','documents','student_portal','teacher_portal','guardian_portal','reporting','alumni','health'], 3, now());

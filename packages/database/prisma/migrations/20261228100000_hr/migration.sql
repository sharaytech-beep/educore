-- Module 23a — Ressources humaines (PRD module 12) : employés, postes, contrats, congés, absences, dossier RH,
-- éléments de rémunération mensuels (export vers un logiciel de paie externe, pas de paie complète).

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('active', 'suspended', 'left');

-- CreateEnum
CREATE TYPE "EmploymentContractType" AS ENUM ('permanent', 'fixed_term', 'internship', 'service');

-- CreateEnum
CREATE TYPE "LeaveRequestStatus" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

-- CreateEnum
CREATE TYPE "PayrollItemKind" AS ENUM ('earning', 'deduction');

-- CreateTable
CREATE TABLE "hr_positions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "department_id" UUID,
    "description" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "hr_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "employee_number" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "gender" TEXT,
    "birth_date" DATE,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "national_id" TEXT,
    "hire_date" DATE NOT NULL,
    "position_id" UUID,
    "department_id" UUID,
    "status" "EmployeeStatus" NOT NULL DEFAULT 'active',
    "left_on" DATE,
    "left_reason" TEXT,
    "user_id" UUID,
    "teacher_id" UUID,
    "emergency_contact" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employment_contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "type" "EmploymentContractType" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "gross_salary" INTEGER,
    "weekly_hours" INTEGER,
    "reference" TEXT,
    "notes" TEXT,
    "file_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "employment_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_types" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "annual_days" INTEGER,
    "paid" BOOLEAN NOT NULL DEFAULT true,
    "requires_document" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public_holidays" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "leave_type_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "days" INTEGER NOT NULL,
    "reason" TEXT,
    "file_id" UUID,
    "status" "LeaveRequestStatus" NOT NULL DEFAULT 'pending',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,

    CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_absences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "justified" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "file_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "employee_absences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "file_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "employee_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_periods" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "period" TEXT NOT NULL,
    "closed_at" TIMESTAMPTZ(3),
    "closed_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payroll_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" "PayrollItemKind" NOT NULL,
    "label" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "from_contract" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "payroll_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_positions_institution_id_idx" ON "hr_positions"("institution_id");

-- CreateIndex
CREATE INDEX "employees_institution_id_status_idx" ON "employees"("institution_id", "status");

-- CreateIndex
CREATE INDEX "employees_user_id_idx" ON "employees"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_institution_id_employee_number_key" ON "employees"("institution_id", "employee_number");

-- CreateIndex
CREATE INDEX "employment_contracts_institution_id_idx" ON "employment_contracts"("institution_id");

-- CreateIndex
CREATE INDEX "employment_contracts_employee_id_idx" ON "employment_contracts"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_institution_id_code_key" ON "leave_types"("institution_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "public_holidays_institution_id_date_key" ON "public_holidays"("institution_id", "date");

-- CreateIndex
CREATE INDEX "leave_requests_institution_id_status_start_date_idx" ON "leave_requests"("institution_id", "status", "start_date");

-- CreateIndex
CREATE INDEX "leave_requests_employee_id_idx" ON "leave_requests"("employee_id");

-- CreateIndex
CREATE INDEX "employee_absences_institution_id_start_date_idx" ON "employee_absences"("institution_id", "start_date");

-- CreateIndex
CREATE INDEX "employee_absences_employee_id_idx" ON "employee_absences"("employee_id");

-- CreateIndex
CREATE INDEX "employee_documents_employee_id_idx" ON "employee_documents"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_institution_id_period_key" ON "payroll_periods"("institution_id", "period");

-- CreateIndex
CREATE INDEX "payroll_items_period_id_employee_id_idx" ON "payroll_items"("period_id", "employee_id");

-- CreateIndex
CREATE INDEX "payroll_items_institution_id_idx" ON "payroll_items"("institution_id");

-- AddForeignKey
ALTER TABLE "hr_positions" ADD CONSTRAINT "hr_positions_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_positions" ADD CONSTRAINT "hr_positions_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "hr_positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public_holidays" ADD CONSTRAINT "public_holidays_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_absences" ADD CONSTRAINT "employee_absences_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_absences" ADD CONSTRAINT "employee_absences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_absences" ADD CONSTRAINT "employee_absences_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "payroll_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes métier ──────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "employees" ADD CONSTRAINT "employees_left_check"
  CHECK (("status" = 'left') = ("left_on" IS NOT NULL));
-- Un compte EDUCORE n'est relié qu'à une fiche employé active par établissement.
CREATE UNIQUE INDEX "employees_user_key" ON "employees"("institution_id", "user_id")
  WHERE "user_id" IS NOT NULL AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX "hr_positions_title_key" ON "hr_positions"("institution_id", lower(btrim("title")))
  WHERE "archived_at" IS NULL;

ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_dates_check"
  CHECK ("end_date" IS NULL OR "end_date" >= "start_date");
ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_salary_check"
  CHECK ("gross_salary" IS NULL OR "gross_salary" >= 0);
ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_hours_check"
  CHECK ("weekly_hours" IS NULL OR "weekly_hours" BETWEEN 1 AND 80);
-- Deux contrats d'un même employé ne se chevauchent jamais (fin vide = sans terme).
ALTER TABLE "employment_contracts" ADD CONSTRAINT "employment_contracts_no_overlap"
  EXCLUDE USING gist ("employee_id" WITH =, daterange("start_date", "end_date", '[]') WITH &&)
  WHERE ("deleted_at" IS NULL);

ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_days_check"
  CHECK ("annual_days" IS NULL OR "annual_days" BETWEEN 0 AND 366);

ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_dates_check"
  CHECK ("end_date" >= "start_date" AND "days" >= 0);
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_decision_check"
  CHECK (("status" IN ('approved', 'rejected')) = ("decided_at" IS NOT NULL));
-- Deux congés en cours ou accordés d'un même employé ne se chevauchent jamais.
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_no_overlap"
  EXCLUDE USING gist ("employee_id" WITH =, daterange("start_date", "end_date", '[]') WITH &&)
  WHERE ("status" IN ('pending', 'approved'));

ALTER TABLE "employee_absences" ADD CONSTRAINT "employee_absences_dates_check"
  CHECK ("end_date" >= "start_date");

ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_period_check"
  CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_closed_check"
  CHECK (("closed_at" IS NULL) = ("closed_by_id" IS NULL));
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_amount_check" CHECK ("amount" > 0);

-- ─── Isolation des établissements ────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['hr_positions', 'employees', 'employment_contracts', 'leave_types', 'public_holidays',
                           'leave_requests', 'employee_absences', 'employee_documents', 'payroll_periods',
                           'payroll_items']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
                   'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END $$;

-- ─── Permissions et rôle « Responsable RH » (sensible) dans les établissements existants ─
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('hr.employee.read', 'hr', NULL),
       ('hr.employee.manage', 'hr', NULL),
       ('hr.leave.request', 'hr', NULL),
       ('hr.leave.approve', 'hr', NULL),
       ('hr.payroll.manage', 'hr', NULL),
       ('hr.payroll.export', 'hr', NULL)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "roles" ("institution_id", "code", "name", "is_system", "is_sensitive", "updated_at")
SELECT i."id", 'hr_manager', 'Responsable RH', true, true, CURRENT_TIMESTAMP
  FROM "institutions" i
 WHERE i."deleted_at" IS NULL
   AND NOT EXISTS (SELECT 1 FROM "roles" r WHERE r."institution_id" = i."id" AND r."code" = 'hr_manager');

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('hr.employee.read', 'institution_admin', 'full'),
          ('hr.employee.read', 'hr_manager', 'full'),
          ('hr.employee.manage', 'institution_admin', 'full'),
          ('hr.employee.manage', 'hr_manager', 'full'),
          ('hr.leave.approve', 'institution_admin', 'full'),
          ('hr.leave.approve', 'hr_manager', 'full'),
          ('hr.payroll.manage', 'institution_admin', 'full'),
          ('hr.payroll.manage', 'hr_manager', 'full'),
          ('hr.payroll.export', 'institution_admin', 'full'),
          ('hr.payroll.export', 'hr_manager', 'full'),
          ('hr.payroll.export', 'accountant', 'full'),
          ('hr.leave.request', 'institution_admin', 'policy'),
          ('hr.leave.request', 'academic_director', 'policy'),
          ('hr.leave.request', 'registrar', 'policy'),
          ('hr.leave.request', 'accountant', 'policy'),
          ('hr.leave.request', 'teacher', 'policy'),
          ('hr.leave.request', 'hr_manager', 'policy')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

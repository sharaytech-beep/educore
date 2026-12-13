-- Module 23b : bâtiments (structure du module 02), équipements, historique, maintenance et incidents (D-94).

-- CreateEnum
CREATE TYPE "EquipmentCategory" AS ENUM ('computer', 'projector', 'audiovisual', 'network', 'furniture', 'medical', 'lab', 'vehicle', 'other');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('in_service', 'in_repair', 'out_of_service', 'disposed');

-- CreateEnum
CREATE TYPE "EquipmentCondition" AS ENUM ('new', 'good', 'fair', 'poor');

-- CreateEnum
CREATE TYPE "MaintenanceKind" AS ENUM ('preventive', 'corrective');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('planned', 'done', 'cancelled');

-- CreateEnum
CREATE TYPE "IncidentPriority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('open', 'in_progress', 'resolved', 'rejected');

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "building_id" UUID,
ADD COLUMN     "floor" INTEGER;

-- CreateTable
CREATE TABLE "buildings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "floors" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "inventory_number" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "EquipmentCategory" NOT NULL,
    "brand" TEXT,
    "model" TEXT,
    "serial_number" TEXT,
    "campus_id" UUID NOT NULL,
    "room_id" UUID,
    "assigned_user_id" UUID,
    "status" "EquipmentStatus" NOT NULL DEFAULT 'in_service',
    "condition" "EquipmentCondition" NOT NULL DEFAULT 'good',
    "purchased_on" DATE,
    "purchase_cost" INTEGER,
    "supplier" TEXT,
    "warranty_ends_on" DATE,
    "notes" TEXT,
    "disposed_on" DATE,
    "disposal_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "equipment_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" UUID,

    CONSTRAINT "equipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "equipment_id" UUID,
    "room_id" UUID,
    "incident_id" UUID,
    "kind" "MaintenanceKind" NOT NULL,
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'planned',
    "title" TEXT NOT NULL,
    "scheduled_on" DATE NOT NULL,
    "completed_on" DATE,
    "provider" TEXT,
    "cost" INTEGER,
    "report" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "updated_by_id" UUID,

    CONSTRAINT "maintenance_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "IncidentPriority" NOT NULL DEFAULT 'normal',
    "status" "IncidentStatus" NOT NULL DEFAULT 'open',
    "campus_id" UUID,
    "room_id" UUID,
    "equipment_id" UUID,
    "file_id" UUID,
    "reported_by_id" UUID NOT NULL,
    "resolved_at" TIMESTAMPTZ(3),
    "resolved_by_id" UUID,
    "resolution" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "buildings_institution_id_campus_id_idx" ON "buildings"("institution_id", "campus_id");

-- CreateIndex
CREATE INDEX "equipment_institution_id_status_idx" ON "equipment"("institution_id", "status");

-- CreateIndex
CREATE INDEX "equipment_room_id_idx" ON "equipment"("room_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_institution_id_inventory_number_key" ON "equipment"("institution_id", "inventory_number");

-- CreateIndex
CREATE INDEX "equipment_events_equipment_id_created_at_idx" ON "equipment_events"("equipment_id", "created_at");

-- CreateIndex
CREATE INDEX "maintenance_jobs_institution_id_status_scheduled_on_idx" ON "maintenance_jobs"("institution_id", "status", "scheduled_on");

-- CreateIndex
CREATE INDEX "maintenance_jobs_equipment_id_idx" ON "maintenance_jobs"("equipment_id");

-- CreateIndex
CREATE INDEX "incidents_institution_id_status_created_at_idx" ON "incidents"("institution_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "incidents_reported_by_id_idx" ON "incidents"("reported_by_id");

-- CreateIndex
CREATE INDEX "rooms_building_id_idx" ON "rooms"("building_id");

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_assigned_user_id_fkey" FOREIGN KEY ("assigned_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_events" ADD CONSTRAINT "equipment_events_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_events" ADD CONSTRAINT "equipment_events_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ─── Contraintes métier ──────────────────────────────────────────────────────
CREATE UNIQUE INDEX "buildings_name_key" ON "buildings"("institution_id", "campus_id", lower(btrim("name")))
  WHERE "deleted_at" IS NULL;
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_floors_check" CHECK ("floors" BETWEEN 1 AND 100);
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_floor_check" CHECK ("floor" IS NULL OR "floor" BETWEEN -5 AND 100);

ALTER TABLE "equipment" ADD CONSTRAINT "equipment_cost_check" CHECK ("purchase_cost" IS NULL OR "purchase_cost" >= 0);
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_disposed_check"
  CHECK (("status" = 'disposed') = ("disposed_on" IS NOT NULL));

ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_target_check"
  CHECK ("equipment_id" IS NOT NULL OR "room_id" IS NOT NULL);
ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_cost_check" CHECK ("cost" IS NULL OR "cost" >= 0);
ALTER TABLE "maintenance_jobs" ADD CONSTRAINT "maintenance_jobs_done_check"
  CHECK (("status" = 'done') = ("completed_on" IS NOT NULL));

ALTER TABLE "incidents" ADD CONSTRAINT "incidents_resolved_check"
  CHECK (("status" IN ('resolved', 'rejected')) = ("resolved_at" IS NOT NULL));

-- ─── Reprise : les noms de bâtiment déjà saisis sur les salles deviennent des bâtiments ─
INSERT INTO "buildings" ("institution_id", "campus_id", "name", "updated_at")
SELECT DISTINCT ON (r."institution_id", r."campus_id", lower(btrim(r."building")))
       r."institution_id", r."campus_id", btrim(r."building"), CURRENT_TIMESTAMP
  FROM "rooms" r
 WHERE r."building" IS NOT NULL AND btrim(r."building") <> '' AND r."deleted_at" IS NULL
 ORDER BY r."institution_id", r."campus_id", lower(btrim(r."building")), r."created_at";

UPDATE "rooms" r
   SET "building_id" = b."id", "building" = b."name"
  FROM "buildings" b
 WHERE b."institution_id" = r."institution_id" AND b."campus_id" = r."campus_id"
   AND lower(b."name") = lower(btrim(r."building")) AND b."deleted_at" IS NULL;

-- ─── Isolation des établissements ────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['buildings', 'equipment', 'equipment_events', 'maintenance_jobs', 'incidents']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
                   'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END $$;

-- ─── Permissions (déjà au catalogue : garanties pour les établissements existants) ─
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('facilities.equipment.manage', 'facilities', NULL),
       ('facilities.incident.report', 'facilities', NULL)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('facilities.equipment.manage', 'institution_admin', 'full'),
          ('facilities.incident.report', 'institution_admin', 'full'),
          ('facilities.incident.report', 'academic_director', 'full'),
          ('facilities.incident.report', 'registrar', 'full'),
          ('facilities.incident.report', 'accountant', 'full'),
          ('facilities.incident.report', 'teacher', 'full')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

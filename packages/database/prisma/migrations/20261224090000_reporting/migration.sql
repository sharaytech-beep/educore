-- CreateTable
CREATE TABLE "report_cache" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "report_cache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dashboard_layouts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "institution_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "widgets" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dashboard_layouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "report_cache_expires_at_idx" ON "report_cache"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "report_cache_institution_id_key_key" ON "report_cache"("institution_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "dashboard_layouts_institution_id_user_id_key" ON "dashboard_layouts"("institution_id", "user_id");

-- CreateIndex
CREATE INDEX "student_status_history_institution_id_to_status_created_at_idx" ON "student_status_history"("institution_id", "to_status", "created_at");

-- AddForeignKey
ALTER TABLE "report_cache" ADD CONSTRAINT "report_cache_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dashboard_layouts" ADD CONSTRAINT "dashboard_layouts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dashboard_layouts" ADD CONSTRAINT "dashboard_layouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Isolation des etablissements
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['report_cache', 'dashboard_layouts'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (institution_id = educore_current_institution()) '
      'WITH CHECK (institution_id = educore_current_institution())', t);
  END LOOP;
END
$$;

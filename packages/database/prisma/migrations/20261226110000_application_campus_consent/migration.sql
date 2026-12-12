-- Formulaire d'admission du site : campus souhaité et consentement (politique de confidentialité, conditions générales).
ALTER TABLE "applications" ADD COLUMN "campus_id" UUID;
ALTER TABLE "applications" ADD COLUMN "consented_at" TIMESTAMPTZ(3);

CREATE INDEX "applications_campus_id_idx" ON "applications"("campus_id");
ALTER TABLE "applications" ADD CONSTRAINT "applications_campus_id_fkey" FOREIGN KEY ("campus_id") REFERENCES "campuses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

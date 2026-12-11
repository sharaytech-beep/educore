-- Module 13 : modèle de relevé de notes choisi par l'établissement (D-53).
-- AlterTable
ALTER TABLE "deliberation_settings" ADD COLUMN     "bulletin_template" TEXT NOT NULL DEFAULT 'deliberations.transcript_components';

ALTER TABLE "deliberation_settings" ADD CONSTRAINT "deliberation_settings_bulletin_check"
  CHECK (bulletin_template LIKE 'deliberations.%');

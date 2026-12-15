-- Format de l'export Excel des promotions, réglé par l'établissement (vide : format proposé par défaut).
ALTER TABLE "deliberation_settings" ADD COLUMN "promotion_export" JSONB;

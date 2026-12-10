-- AlterTable
ALTER TABLE "institutions" ADD COLUMN     "brand_accent_color" CHAR(7),
ADD COLUMN     "brand_primary_color" CHAR(7);


-- Couleurs au format #rrggbb uniquement (elles sont injectées dans le style de l'interface).
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_brand_primary_color_check"
  CHECK ("brand_primary_color" IS NULL OR "brand_primary_color" ~ '^#[0-9a-f]{6}$');
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_brand_accent_color_check"
  CHECK ("brand_accent_color" IS NULL OR "brand_accent_color" ~ '^#[0-9a-f]{6}$');

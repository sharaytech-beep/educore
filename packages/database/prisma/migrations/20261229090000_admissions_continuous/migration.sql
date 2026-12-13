-- Admissions en continu : une campagne peut ne pas avoir de date de clôture.
ALTER TABLE "admission_campaigns" ALTER COLUMN "closes_on" DROP NOT NULL;

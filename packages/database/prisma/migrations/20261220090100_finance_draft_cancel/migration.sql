-- Un brouillon annulé n'a jamais reçu de numéro : le numéro et la date d'émission vont de pair, un brouillon n'en
-- a pas, une facture émise (émise, partiellement payée, payée) en a toujours.
ALTER TABLE "invoices" DROP CONSTRAINT "invoices_number_check";
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_number_check"
  CHECK ((number IS NULL) = (issued_at IS NULL)
     AND (status <> 'draft' OR number IS NULL)
     AND (status NOT IN ('issued', 'partially_paid', 'paid') OR number IS NOT NULL));

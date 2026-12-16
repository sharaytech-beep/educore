-- Demandes de relevé et d'attestation de réussite (D-106) : la demande est délivrée en remettant un document déjà
-- émis depuis les délibérations ; le même document peut répondre à plusieurs demandes de l'étudiant.
DROP INDEX "document_requests_document_id_key";
CREATE INDEX "document_requests_document_id_idx" ON "document_requests"("document_id");

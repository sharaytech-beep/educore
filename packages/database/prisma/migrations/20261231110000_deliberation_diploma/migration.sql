-- Diplôme émis pour un résultat de délibération annuelle (dernier niveau de la formation). Lien vers le registre
-- des documents, comme le relevé et l'attestation : le verrou des résultats validés ne contrôle pas cette colonne.
ALTER TABLE "deliberation_results" ADD COLUMN "diploma_document_id" UUID;

-- D-103 : un numéro de document n'est réservé que par un document valide. Un document révoqué garde son numéro
-- (historique, page de vérification) et le libère pour le document qui le remplace : une attestation refaite
-- (signature ajoutée, intitulés corrigés) reprend le numéro officiel de l'établissement.
DROP INDEX "generated_documents_institution_id_number_key";
CREATE UNIQUE INDEX "generated_documents_number_valid_unique"
  ON "generated_documents" ("institution_id", "number")
  WHERE "revoked_at" IS NULL;
CREATE INDEX "generated_documents_institution_id_number_idx" ON "generated_documents" ("institution_id", "number");

-- Le directeur des études, qui émet relevés, attestations et diplômes, peut aussi les révoquer pour les refaire.
INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", 'full'::"PermissionGrant"
  FROM "roles" r
  JOIN "permissions" p ON p."code" = 'documents.document.revoke'
 WHERE r."code" = 'academic_director' AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

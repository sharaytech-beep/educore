-- Import d'une promotion (historique des notes) : permission accordée aux rôles par défaut existants.
INSERT INTO "permissions" ("code", "module", "description")
VALUES ('deliberations.history.import', 'deliberations', 'promotions passées, depuis l''Excel de l''établissement')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("institution_id", "role_id", "permission_id", "grant")
SELECT r."institution_id", r."id", p."id", g."grant"::"PermissionGrant"
  FROM (VALUES
          ('deliberations.history.import', 'institution_admin', 'full'),
          ('deliberations.history.import', 'academic_director', 'full')
       ) AS g("code", "role", "grant")
  JOIN "permissions" p ON p."code" = g."code"
  JOIN "roles" r ON r."code" = g."role" AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

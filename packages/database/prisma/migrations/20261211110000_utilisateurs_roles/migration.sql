-- Module 03 : utilisateurs et rôles.

-- Nombre d'établissements dont un compte est membre actif ou invité. Un établissement ne voit que ses propres
-- appartenances (RLS) ; ce compteur, sans aucun détail, lui dit seulement si le compte est partagé : on ne
-- modifie alors pas l'identité (nom) d'une personne qui appartient aussi à un autre établissement.
CREATE FUNCTION educore_user_membership_count(p_user_id uuid)
  RETURNS bigint
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$ SELECT count(*) FROM user_institutions ui WHERE ui.user_id = p_user_id AND ui.status <> 'disabled' $$;

-- Nom de rôle unique sans tenir compte de la casse, parmi les rôles non supprimés.
DROP INDEX IF EXISTS "roles_institution_id_name_key";
CREATE UNIQUE INDEX "roles_name_unique" ON "roles" ("institution_id", lower("name")) WHERE "deleted_at" IS NULL;

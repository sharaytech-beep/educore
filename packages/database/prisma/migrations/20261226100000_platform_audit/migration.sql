-- Module 19 : journal de plateforme pour le Super Admin. Les lignes sans établissement (opérations du Super Admin,
-- connexions et refus hors établissement) ne sont pas lisibles par le compte applicatif (RLS) : cette fonction les
-- expose en lecture seule, sans « avant / après » (aucun contenu d'établissement).
CREATE FUNCTION educore_platform_audit(p_query text, p_limit int, p_offset int)
  RETURNS TABLE (id uuid, created_at timestamptz, action text, actor_user_id uuid, entity_type text, entity_id text, ip text, total bigint)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
  AS $$
    SELECT a.id, a.created_at, a.action, a.actor_user_id, a.entity_type, a.entity_id, a.ip, count(*) OVER ()
    FROM audit_logs a
    WHERE a.institution_id IS NULL
      AND (p_query IS NULL OR p_query = '' OR a.action ILIKE '%' || p_query || '%')
    ORDER BY a.created_at DESC
    LIMIT least(greatest(p_limit, 1), 100) OFFSET greatest(p_offset, 0)
  $$;

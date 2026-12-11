-- Lien interne d'une notification : un chemin commençant par « / », y compris l'accueil (« / »),
-- jamais une adresse « //domaine » (qui mènerait hors de l'application).
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_link_internal";
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_link_internal"
  CHECK ("link" IS NULL OR "link" ~ '^/($|[^/\\])');

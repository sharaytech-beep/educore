-- Emblème de l'établissement : version carrée du logo (fichier de la table files, comme logo_file_id).
ALTER TABLE "institutions" ADD COLUMN "emblem_file_id" UUID;

-- Fonds de la carte d'étudiant (recto, verso) fournis par l'établissement (D-99).
ALTER TABLE "institutions" ADD COLUMN "card_front_file_id" UUID, ADD COLUMN "card_back_file_id" UUID;

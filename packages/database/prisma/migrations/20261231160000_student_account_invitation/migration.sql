-- Espace étudiant (module 17) : l'invitation envoyée depuis la fiche d'un étudiant relie le compte créé
-- (ou existant) à son dossier quand elle est acceptée.
ALTER TABLE "invitations" ADD COLUMN "student_id" UUID;

ALTER TABLE "invitations"
  ADD CONSTRAINT "invitations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "invitations_student_id_idx" ON "invitations"("student_id");

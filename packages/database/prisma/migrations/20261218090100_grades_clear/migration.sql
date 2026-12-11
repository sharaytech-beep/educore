-- Module 12 : une note encore modifiable (jamais verrouillée, sans demande de correction) peut être effacée pendant la
-- saisie ; elle redevient « non saisie ». Une note verrouillée n'est jamais supprimée.
DROP TRIGGER "grades_no_delete" ON "grades";

CREATE FUNCTION educore_grade_delete_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.locked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Une note verrouillée n''est jamais supprimée.';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER grades_delete_guard BEFORE DELETE ON "grades"
  FOR EACH ROW EXECUTE FUNCTION educore_grade_delete_guard();

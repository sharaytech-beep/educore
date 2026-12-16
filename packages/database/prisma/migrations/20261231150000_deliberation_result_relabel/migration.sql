-- Intitulés et codes d'UE corrigés par fichier (D-102, correctif D-104) : la recopie des nouveaux codes d'UE
-- dans les résultats d'une délibération validée était refusée par le verrou, ce qui annulait tout le renommage.
-- Dans la transaction de renommage (`set_config('educore.deliberation_relabel', 'on', true)`), seule la clé
-- `unitCodes` de `details` peut changer sur un résultat verrouillé ; notes, moyennes et décisions restent figées.
CREATE OR REPLACE FUNCTION educore_deliberation_result_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  new_details jsonb := NEW.details;
  old_details jsonb := OLD.details;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.locked_at IS NOT NULL THEN
      RAISE EXCEPTION 'Résultat validé : il ne peut pas être supprimé.';
    END IF;
    RETURN OLD;
  END IF;
  IF coalesce(current_setting('educore.deliberation_relabel', true), '') = 'on' THEN
    new_details := NEW.details - 'unitCodes';
    old_details := OLD.details - 'unitCodes';
  END IF;
  IF OLD.locked_at IS NOT NULL
     AND coalesce(current_setting('educore.deliberation_reopen', true), '') <> 'on'
     AND (NEW.average, NEW.credits, NEW.credits_earned, NEW.rank, NEW.engine_status, NEW.borderline,
          NEW.proposed_decision, NEW.proposed_mention, NEW.decision, NEW.mention, NEW.jury_points,
          NEW.final_average, NEW.jury_note, NEW.appreciation, NEW.observation, NEW.absences, new_details,
          NEW.locked_at, NEW.student_id, NEW.deliberation_id)
         IS DISTINCT FROM
         (OLD.average, OLD.credits, OLD.credits_earned, OLD.rank, OLD.engine_status, OLD.borderline,
          OLD.proposed_decision, OLD.proposed_mention, OLD.decision, OLD.mention, OLD.jury_points,
          OLD.final_average, OLD.jury_note, OLD.appreciation, OLD.observation, OLD.absences, old_details,
          OLD.locked_at, OLD.student_id, OLD.deliberation_id) THEN
    RAISE EXCEPTION 'Résultat validé et verrouillé : seule une réouverture exceptionnelle permet de le modifier.';
  END IF;
  RETURN NEW;
END $$;

-- Un congé accordé puis annulé garde la trace de sa décision (qui, quand) : seule une demande en attente n'en a pas.
ALTER TABLE "leave_requests" DROP CONSTRAINT "leave_requests_decision_check";
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_decision_check"
  CHECK (
    ("status" IN ('approved', 'rejected') AND "decided_at" IS NOT NULL)
    OR ("status" = 'pending' AND "decided_at" IS NULL)
    OR "status" = 'cancelled'
  );

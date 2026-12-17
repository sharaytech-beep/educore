/**
 * Permissions du module 12 (catalogue : packages/permissions, PERMISSIONS.md §3.10). La saisie est réservée à
 * l'enseignant affecté à la classe et à la matière (policy du module 09), y compris pour un rôle en droit complet.
 * Les barèmes relèvent de `grades.assessment.manage` en droit complet (D-48).
 */
export const GradesPermissions = {
  manage: 'grades.assessment.manage',
  exams: 'grades.exam_session.manage',
  read: 'grades.grade.read',
  enter: 'grades.grade.enter',
  validate: 'grades.grade.validate',
  request: 'grades.correction.request',
  approve: 'grades.correction.approve',
} as const;

/** Actions du module 12 écrites dans le journal d'audit. */
export const GradesAudit = {
  scaleCreated: 'grades.scale.created',
  scaleUpdated: 'grades.scale.updated',
  assessmentCreated: 'grades.assessment.created',
  assessmentUpdated: 'grades.assessment.updated',
  assessmentDeleted: 'grades.assessment.deleted',
  assessmentStatus: 'grades.assessment.status_changed',
  assessmentValidated: 'grades.assessment.validated',
  gradesSaved: 'grades.grade.saved',
  gradesImported: 'grades.grade.imported',
  assessmentImported: 'grades.assessment.imported',
  correctionRequested: 'grades.correction.requested',
  correctionApproved: 'grades.correction.approved',
  correctionRejected: 'grades.correction.rejected',
  claimCreated: 'grades.claim.created',
  claimAnswered: 'grades.claim.answered',
  examSessionCreated: 'grades.exam_session.created',
  examSessionUpdated: 'grades.exam_session.updated',
  paperCreated: 'grades.exam_paper.created',
  paperUpdated: 'grades.exam_paper.updated',
  candidatesGenerated: 'grades.exam_candidate.generated',
  candidateExcluded: 'grades.exam_candidate.excluded',
  candidateIncluded: 'grades.exam_candidate.included',
} as const;

/** Événements métier émis (délibérations du module 13, notifications du module 16). */
export const GradesEvents = {
  assessmentValidated: 'grades.assessment_validated',
  correctionApproved: 'grades.correction_approved',
  averagesComputed: 'grades.averages_computed',
  /** Réclamation d'un étudiant (D-108) : { claimId, studentId, classId, subjectId, teachingUnitId, title }. */
  claimSubmitted: 'grades.claim_submitted',
  /** Réponse à une réclamation : { claimId, studentId, title, decision }. */
  claimAnswered: 'grades.claim_answered',
} as const;

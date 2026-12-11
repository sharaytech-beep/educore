/** Actions du module 06 écrites dans le journal d'audit. */
export const AdmissionsAudit = {
  campaignCreated: 'admissions.campaign.created',
  campaignUpdated: 'admissions.campaign.updated',
  campaignProgramsUpdated: 'admissions.campaign.programs_updated',
  campaignStatusChanged: 'admissions.campaign.status_changed',
  requiredDocumentCreated: 'admissions.required_document.created',
  requiredDocumentUpdated: 'admissions.required_document.updated',
  requiredDocumentDeleted: 'admissions.required_document.deleted',
  applicationSubmitted: 'admissions.application.submitted',
  applicationWithdrawn: 'admissions.application.withdrawn',
  applicationStatusChanged: 'admissions.application.status_changed',
  documentReviewed: 'admissions.document.reviewed',
  feeConfirmed: 'admissions.fee.confirmed',
  reviewersAssigned: 'admissions.reviewers.assigned',
  reviewSubmitted: 'admissions.review.submitted',
  decisionProposed: 'admissions.decision.proposed',
  decisionValidated: 'admissions.decision.validated',
  decisionRejected: 'admissions.decision.rejected',
  applicationConverted: 'admissions.application.converted',
  letterGenerated: 'admissions.letter.generated',
} as const;

/**
 * Événements métier publiés dans la table domain_events (outbox, D-24) et consommés par les autres modules.
 *  - admission.accepted : candidature convertie en inscription → le module 07 crée l'étudiant, son matricule et sa
 *    première inscription (charge : AdmissionAcceptedPayload).
 */
export const AdmissionsEvents = {
  accepted: 'admission.accepted',
} as const;

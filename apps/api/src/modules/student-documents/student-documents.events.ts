/** Événements métier émis par les documents de l'étudiant (consommés par le module 16). */
export const StudentDocumentsEvents = {
  /** Demande validée : le document est prêt. Payload : { requestId, studentId, templateKey, documentName }. */
  requestReady: 'documents.request_ready',
} as const;

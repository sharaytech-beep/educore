/** Permissions du module 21, stages et entreprises (catalogue : packages/permissions, PERMISSIONS.md §3). */
export const InternshipsPermissions = {
  manageCompanies: 'internships.company.manage',
  manage: 'internships.internship.manage',
  read: 'internships.internship.read',
  evaluate: 'internships.evaluation.submit',
} as const;

export const InternshipsAudit = {
  partnerSaved: 'internships.partner.saved',
  partnerRemoved: 'internships.partner.removed',
  supervisorSaved: 'internships.supervisor.saved',
  supervisorRemoved: 'internships.supervisor.removed',
  created: 'internships.internship.created',
  updated: 'internships.internship.updated',
  statusChanged: 'internships.internship.status_changed',
  evaluated: 'internships.internship.evaluated',
  defense: 'internships.internship.defense_set',
  validated: 'internships.internship.validated',
  report: 'internships.internship.report_submitted',
  attendance: 'internships.attendance.recorded',
} as const;

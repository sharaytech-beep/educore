/**
 * Catalogue des permissions, transcrit de la matrice de PERMISSIONS.md §3.
 * Le test `catalog.test.ts` vérifie que ce fichier et le document restent identiques :
 * toute nouvelle permission s'ajoute aux deux.
 * Droits : 'full' = accordé dans la portée du rôle ; 'policy' = accordé et limité par une policy du module.
 */
export const PERMISSIONS = [
  { code: 'platform.institution.create', roles: { platform_admin: 'full' } },
  { code: 'platform.institution.update', roles: { platform_admin: 'full' } },
  { code: 'platform.institution.suspend', roles: { platform_admin: 'full' } },
  {
    code: 'platform.plan.manage',
    description: 'offres, limites',
    roles: { platform_admin: 'full' },
  },
  { code: 'platform.module.manage', description: 'registre', roles: { platform_admin: 'full' } },
  { code: 'platform.subscription.manage', roles: { platform_admin: 'full' } },
  {
    code: 'platform.stats.read',
    description: 'agrégats sans contenu confidentiel',
    roles: { platform_admin: 'full' },
  },
  { code: 'platform.security_log.read', roles: { platform_admin: 'full' } },
  { code: 'platform.exceptional_access.request', roles: { platform_admin: 'full' } },
  {
    code: 'platform.exceptional_access.review',
    description: 'voir et révoquer les accès à son établissement',
    roles: { institution_admin: 'full' },
  },
  {
    code: 'institution.settings.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
    },
  },
  { code: 'institution.settings.update', roles: { institution_admin: 'full' } },
  { code: 'institution.campus.manage', roles: { institution_admin: 'full' } },
  {
    code: 'institution.department.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'institution.room.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'institution.academic_year.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  { code: 'institution.academic_year.close', roles: { institution_admin: 'full' } },
  { code: 'institution.signatory.manage', roles: { institution_admin: 'full' } },
  { code: 'institution.numbering.manage', roles: { institution_admin: 'full' } },
  {
    code: 'institution.module.toggle',
    description: "activer et désactiver dans les limites de l'offre",
    roles: { institution_admin: 'full' },
  },
  {
    code: 'users.user.read',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  { code: 'users.user.invite', roles: { institution_admin: 'full' } },
  { code: 'users.user.update', roles: { institution_admin: 'full' } },
  { code: 'users.user.deactivate', roles: { institution_admin: 'full' } },
  { code: 'users.session.revoke', roles: { institution_admin: 'full' } },
  { code: 'roles.role.read', roles: { institution_admin: 'full', academic_director: 'full' } },
  {
    code: 'roles.role.manage',
    description: 'rôles personnalisés, matrice',
    roles: { institution_admin: 'full' },
  },
  { code: 'roles.assignment.manage', roles: { institution_admin: 'full' } },
  { code: 'audit.log.read', roles: { institution_admin: 'full' } },
  {
    code: 'dashboard.director.read',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'academics.structure.read',
    description: 'diplômes, formations, niveaux, classes, UE, matières',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      teacher: 'policy',
    },
  },
  {
    code: 'academics.structure.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'academics.curriculum.manage',
    description: 'maquettes par année, duplication',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'academics.grading_rule.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'academics.material.read',
    description: 'supports de cours',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      teacher: 'policy',
      student: 'policy',
    },
  },
  {
    code: 'academics.material.publish',
    roles: { institution_admin: 'full', academic_director: 'full', teacher: 'policy' },
  },
  {
    code: 'admissions.campaign.read',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  { code: 'admissions.campaign.manage', roles: { institution_admin: 'full', registrar: 'full' } },
  {
    code: 'admissions.application.read',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  {
    code: 'admissions.application.update_status',
    roles: { institution_admin: 'full', registrar: 'full' },
  },
  {
    code: 'admissions.application.review',
    description: 'évaluer, commenter',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  {
    code: 'admissions.decision.validate',
    description: 'décision finale',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'admissions.fee.confirm',
    description: 'frais de candidature encaissés',
    roles: { institution_admin: 'full', registrar: 'full', accountant: 'full' },
  },
  {
    code: 'admissions.application.convert',
    description: 'en étudiant',
    roles: { institution_admin: 'full', registrar: 'full' },
  },
  {
    code: 'students.student.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      teacher: 'policy',
      student: 'policy',
      guardian: 'policy',
    },
  },
  { code: 'students.student.create', roles: { institution_admin: 'full', registrar: 'full' } },
  { code: 'students.student.update', roles: { institution_admin: 'full', registrar: 'full' } },
  {
    code: 'students.student.update_self',
    description: 'champs personnels autorisés, PRD §8 règle 13',
    roles: { student: 'policy' },
  },
  {
    code: 'students.status.change',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  { code: 'students.enrollment.create', roles: { institution_admin: 'full', registrar: 'full' } },
  { code: 'students.enrollment.update', roles: { institution_admin: 'full', registrar: 'full' } },
  { code: 'students.guardian.manage', roles: { institution_admin: 'full', registrar: 'full' } },
  { code: 'students.document.validate', roles: { institution_admin: 'full', registrar: 'full' } },
  { code: 'students.import.run', roles: { institution_admin: 'full', registrar: 'full' } },
  {
    code: 'students.export.run',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      teacher: 'policy',
    },
  },
  { code: 'documents.template.manage', roles: { institution_admin: 'full', registrar: 'full' } },
  {
    code: 'documents.document.generate',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
    },
  },
  {
    code: 'documents.document.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      student: 'policy',
      guardian: 'policy',
    },
  },
  {
    code: 'documents.document.revoke',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  {
    code: 'documents.request.create',
    roles: { institution_admin: 'full', registrar: 'full', student: 'policy' },
  },
  { code: 'documents.request.approve', roles: { institution_admin: 'full', registrar: 'full' } },
  { code: 'documents.card.generate', roles: { institution_admin: 'full', registrar: 'full' } },
  {
    code: 'teachers.teacher.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      teacher: 'policy',
    },
  },
  {
    code: 'teachers.teacher.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'teachers.contract.manage',
    roles: { institution_admin: 'full', academic_director: 'full', accountant: 'full' },
  },
  {
    code: 'teachers.assignment.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'teachers.availability.update',
    roles: { institution_admin: 'full', academic_director: 'full', teacher: 'policy' },
  },
  {
    code: 'teachers.hours.validate',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'teachers.payroll.read',
    description: 'vacations',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      accountant: 'full',
      teacher: 'policy',
    },
  },
  {
    code: 'schedules.schedule.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'policy',
      student: 'policy',
      guardian: 'policy',
    },
  },
  {
    code: 'schedules.schedule.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'schedules.conflict.override',
    description: 'forcer un avertissement, avec motif',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'schedules.session.complete',
    roles: { institution_admin: 'full', academic_director: 'full', teacher: 'policy' },
  },
  {
    code: 'attendance.record.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'policy',
      student: 'policy',
      guardian: 'policy',
    },
  },
  { code: 'attendance.record.take', description: "faire l'appel", roles: { teacher: 'policy' } },
  {
    code: 'attendance.record.correct',
    description: 'après verrouillage, tracé',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  { code: 'attendance.justification.submit', roles: { student: 'policy', guardian: 'policy' } },
  {
    code: 'attendance.justification.review',
    roles: { institution_admin: 'full', registrar: 'full' },
  },
  {
    code: 'attendance.threshold.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'grades.assessment.manage',
    roles: { institution_admin: 'full', academic_director: 'full', teacher: 'policy' },
  },
  {
    code: 'grades.exam_session.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'grades.grade.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'policy',
      student: 'policy',
      guardian: 'policy',
    },
  },
  { code: 'grades.grade.enter', roles: { teacher: 'policy' } },
  {
    code: 'grades.grade.validate',
    description: 'verrouille',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  { code: 'grades.correction.request', roles: { academic_director: 'full', teacher: 'policy' } },
  {
    code: 'grades.correction.approve',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'deliberations.deliberation.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'policy',
    },
  },
  {
    code: 'deliberations.deliberation.manage',
    description: "étapes jusqu'à la décision",
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'deliberations.decision.validate',
    description: 'validation officielle',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'deliberations.results.publish',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'deliberations.deliberation.reopen',
    description: 'exceptionnel, motif et audit',
    roles: { institution_admin: 'full' },
  },
  {
    code: 'deliberations.history.import',
    description: "promotions passées, depuis l'Excel de l'établissement",
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'finance.fee_structure.manage',
    roles: { institution_admin: 'full', accountant: 'full' },
  },
  {
    code: 'finance.invoice.read',
    roles: {
      institution_admin: 'full',
      registrar: 'full',
      accountant: 'full',
      student: 'policy',
      guardian: 'policy',
    },
  },
  { code: 'finance.invoice.create', roles: { institution_admin: 'full', accountant: 'full' } },
  {
    code: 'finance.invoice.cancel',
    description: 'avoir, motif',
    roles: { institution_admin: 'full', accountant: 'full' },
  },
  {
    code: 'finance.discount.request',
    roles: { institution_admin: 'full', registrar: 'full', accountant: 'full' },
  },
  {
    code: 'finance.discount.approve',
    description: 'au-dessus du seuil : DG',
    roles: { institution_admin: 'full', accountant: 'full' },
  },
  {
    code: 'finance.payment.read',
    roles: { institution_admin: 'full', accountant: 'full', student: 'policy', guardian: 'policy' },
  },
  { code: 'finance.payment.create', roles: { institution_admin: 'full', accountant: 'full' } },
  {
    code: 'finance.payment.cancel',
    description: 'motif, audit',
    roles: { institution_admin: 'full', accountant: 'full' },
  },
  {
    code: 'finance.payment.pay_online',
    description: 'mobile money, adaptateur actif',
    roles: { student: 'policy', guardian: 'policy' },
  },
  { code: 'finance.refund.request', roles: { institution_admin: 'full', accountant: 'full' } },
  { code: 'finance.refund.approve', roles: { institution_admin: 'full' } },
  {
    code: 'finance.cash.operate',
    description: 'ouvrir, encaisser, clôturer',
    roles: { accountant: 'full' },
  },
  {
    code: 'finance.cash.supervise',
    description: 'journaux, écarts',
    roles: { institution_admin: 'full', accountant: 'full' },
  },
  {
    code: 'finance.debt.read',
    roles: { institution_admin: 'full', registrar: 'full', accountant: 'full' },
  },
  {
    code: 'finance.reminder.send',
    roles: { institution_admin: 'full', registrar: 'full', accountant: 'full' },
  },
  { code: 'finance.report.read', roles: { institution_admin: 'full', accountant: 'full' } },
  {
    code: 'communication.template.manage',
    roles: { institution_admin: 'full', registrar: 'full' },
  },
  {
    code: 'communication.announcement.publish',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'policy',
    },
  },
  {
    code: 'communication.message.send',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      teacher: 'policy',
      student: 'policy',
      guardian: 'policy',
    },
  },
  { code: 'communication.delivery_log.read', roles: { institution_admin: 'full' } },
  {
    code: 'communication.site.manage',
    description: 'bandeau d’annonces du site public (D-92)',
    roles: { institution_admin: 'full', registrar: 'full' },
  },
  {
    code: 'reporting.admin.read',
    description: 'effectifs, admissions',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  {
    code: 'reporting.academic.read',
    description: 'réussite, présence',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  { code: 'reporting.finance.read', roles: { institution_admin: 'full', accountant: 'full' } },
  {
    code: 'reporting.export.run',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
    },
  },
  {
    code: 'internships.company.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'internships.internship.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'internships.internship.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'policy',
      student: 'policy',
    },
  },
  { code: 'internships.evaluation.submit', roles: { teacher: 'policy' } },
  {
    code: 'health.facility.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  {
    code: 'health.rotation.manage',
    roles: { institution_admin: 'full', academic_director: 'full' },
  },
  { code: 'health.logbook.declare', roles: { student: 'policy' } },
  {
    code: 'health.logbook.validate',
    description: 'encadreur, compte externe limité à ses stagiaires',
    roles: { academic_director: 'full', teacher: 'policy' },
  },
  {
    code: 'library.catalog.manage',
    description: 'enseignant : ses ressources',
    roles: { institution_admin: 'full', academic_director: 'full', teacher: 'policy' },
  },
  { code: 'library.loan.manage', roles: { institution_admin: 'full' } },
  {
    code: 'library.resource.read',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      teacher: 'full',
      student: 'policy',
    },
  },
  { code: 'hr.employee.read', roles: { institution_admin: 'full', hr_manager: 'full' } },
  { code: 'hr.employee.manage', roles: { institution_admin: 'full', hr_manager: 'full' } },
  {
    code: 'hr.leave.request',
    description: 'ses propres congés (compte relié à une fiche employé)',
    roles: {
      institution_admin: 'policy',
      academic_director: 'policy',
      registrar: 'policy',
      accountant: 'policy',
      teacher: 'policy',
      hr_manager: 'policy',
    },
  },
  { code: 'hr.leave.approve', roles: { institution_admin: 'full', hr_manager: 'full' } },
  {
    code: 'hr.payroll.manage',
    description: 'salaires : confidentiel',
    roles: { institution_admin: 'full', hr_manager: 'full' },
  },
  {
    code: 'hr.payroll.export',
    roles: { institution_admin: 'full', hr_manager: 'full', accountant: 'full' },
  },
  { code: 'facilities.equipment.manage', roles: { institution_admin: 'full' } },
  {
    code: 'facilities.incident.report',
    roles: {
      institution_admin: 'full',
      academic_director: 'full',
      registrar: 'full',
      accountant: 'full',
      teacher: 'full',
    },
  },
  { code: 'alumni.profile.update_self', roles: { student: 'policy' } },
  {
    code: 'alumni.directory.read',
    roles: { institution_admin: 'full', academic_director: 'full', student: 'policy' },
  },
  { code: 'alumni.graduate.manage', roles: { institution_admin: 'full', registrar: 'full' } },
  {
    code: 'alumni.offer.manage',
    roles: { institution_admin: 'full', academic_director: 'full', registrar: 'full' },
  },
  { code: 'alumni.stats.read', roles: { institution_admin: 'full', academic_director: 'full' } },
] as const;

/** Événements du module 04, écrits dans le journal d'audit (action = nom de l'événement). */
export const AcademicsEvents = {
  degreeCreated: 'academics.degree.created',
  degreeUpdated: 'academics.degree.updated',
  degreeArchived: 'academics.degree.archived',
  degreeRestored: 'academics.degree.restored',
  programCreated: 'academics.program.created',
  programsImported: 'academics.program.imported',
  programUpdated: 'academics.program.updated',
  programFormatChanged: 'academics.program.format_changed',
  programArchived: 'academics.program.archived',
  programRestored: 'academics.program.restored',
  levelCreated: 'academics.level.created',
  levelUpdated: 'academics.level.updated',
  levelDeleted: 'academics.level.deleted',
  specializationCreated: 'academics.specialization.created',
  specializationUpdated: 'academics.specialization.updated',
  specializationArchived: 'academics.specialization.archived',
  specializationRestored: 'academics.specialization.restored',
  subjectCreated: 'academics.subject.created',
  subjectUpdated: 'academics.subject.updated',
  subjectArchived: 'academics.subject.archived',
  subjectRestored: 'academics.subject.restored',
  classCreated: 'academics.class.created',
  classUpdated: 'academics.class.updated',
  classArchived: 'academics.class.archived',
  classRestored: 'academics.class.restored',
  curriculumCreated: 'academics.curriculum.created',
  curriculumUpdated: 'academics.curriculum.updated',
  curriculumDuplicated: 'academics.curriculum.duplicated',
  labelsImported: 'academics.curriculum.labels_imported',
  unitCreated: 'academics.teaching_unit.created',
  unitUpdated: 'academics.teaching_unit.updated',
  unitDeleted: 'academics.teaching_unit.deleted',
  curriculumSubjectAdded: 'academics.curriculum_subject.created',
  curriculumSubjectUpdated: 'academics.curriculum_subject.updated',
  curriculumSubjectRemoved: 'academics.curriculum_subject.deleted',
  gradingRuleCreated: 'academics.grading_rule.created',
  gradingRuleVersioned: 'academics.grading_rule.versioned',
  gradingRuleRetired: 'academics.grading_rule.retired',
} as const;

/**
 * Événement métier publié après l'import des intitulés d'une formation (D-102) : le module 13 met à jour les
 * intitulés recopiés dans les délibérations (rien d'autre n'y change).
 */
export const AcademicsDomainEvents = {
  labelsRenamed: 'academics.labels_renamed',
} as const;

export interface LabelsRenamedPayload {
  programId: string;
  /** Identifiant d'UE (`teaching_units.id`) → nouvel intitulé. */
  units: Record<string, string>;
  /** Identifiant de ligne de maquette (`curriculum_subjects.id`) → nouvel intitulé. */
  lines: Record<string, string>;
  /** Identifiant d'UE → nouveau code (UE importées avec un simple numéro). */
  unitCodes: Record<string, string>;
}

'use client';

import { useCan } from '@/components/providers/me-provider';
import { AssessmentsTable } from './assessments';
import { MyGrades } from './student-grades';

/** Accueil des notes selon le rôle : évaluations (enseignant : les siennes), ou notes de l'étudiant. */
export function GradesHome() {
  const canEnter = useCan('grades.grade.enter');
  const canManage = useCan('grades.assessment.manage');
  const canValidate = useCan('grades.grade.validate');
  // La scolarité lit toutes les notes sans les gérer.
  const office = useCan('students.student.update');
  if (canEnter && !canValidate) return <AssessmentsTable mine />;
  if (canManage || canValidate || office) return <AssessmentsTable mine={false} />;
  return <MyGrades />;
}

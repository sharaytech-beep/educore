'use client';

import { useCan } from '@/components/providers/me-provider';
import { CourseDay } from './courses';
import { MyAttendance } from './student-attendance';

/** Accueil des présences selon le rôle : cours du jour (enseignant), surveillance (scolarité), ou mes absences. */
export function AttendanceHome() {
  const canTake = useCan('attendance.record.take');
  const canCorrect = useCan('attendance.record.correct');
  if (canTake) return <CourseDay mode="teacher" />;
  if (canCorrect) return <CourseDay mode="supervisor" />;
  return <MyAttendance />;
}

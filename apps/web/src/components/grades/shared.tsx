'use client';

import {
  ASSESSMENT_STATUS_LABELS,
  GRADE_CORRECTION_STATUS_LABELS,
  type AssessmentStatus,
  type GradeCorrectionStatus,
  type GradeState,
} from '@educore/validation';
import {
  ClipboardList,
  FileClock,
  Layers,
  MessageSquareWarning,
  Ruler,
  ScrollText,
} from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';

export function GradesTabs() {
  const canManage = useCan('grades.assessment.manage');
  const canEnter = useCan('grades.grade.enter');
  const canValidate = useCan('grades.grade.validate');
  const canRequest = useCan('grades.correction.request');
  const canApprove = useCan('grades.correction.approve');
  const canExams = useCan('grades.exam_session.manage');
  const office = useCan('students.student.update');
  const canAssign = useCan('teachers.assignment.manage');
  const staff = canManage || canEnter || canValidate || office;
  return (
    <SectionTabs
      label="Sections des notes"
      tabs={[
        {
          href: '/notes',
          label: staff
            ? canEnter && !canValidate
              ? 'Mes évaluations'
              : 'Évaluations'
            : 'Mes notes',
          icon: ClipboardList,
        },
        ...(canRequest || canApprove
          ? [{ href: '/notes/corrections', label: 'Corrections', icon: FileClock }]
          : []),
        ...(canRequest
          ? [{ href: '/notes/reclamations', label: 'Réclamations', icon: MessageSquareWarning }]
          : []),
        ...(canExams || canValidate
          ? [{ href: '/notes/examens', label: 'Sessions d’examen', icon: ScrollText }]
          : []),
        ...(canAssign
          ? [{ href: '/notes/responsables-ue', label: 'Responsables d’UE', icon: Layers }]
          : []),
        ...(canManage && canValidate
          ? [{ href: '/notes/baremes', label: 'Barèmes', icon: Ruler }]
          : []),
      ]}
    />
  );
}

const STATUS_TONES: Record<AssessmentStatus, 'neutral' | 'info' | 'warning' | 'success'> = {
  draft: 'neutral',
  open: 'info',
  closed: 'warning',
  validated: 'success',
};

export function AssessmentStatusBadge({ status }: { status: AssessmentStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{ASSESSMENT_STATUS_LABELS[status]}</Badge>;
}

const CORRECTION_TONES: Record<GradeCorrectionStatus, 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export function CorrectionStatusBadge({ status }: { status: GradeCorrectionStatus }) {
  return <Badge tone={CORRECTION_TONES[status]}>{GRADE_CORRECTION_STATUS_LABELS[status]}</Badge>;
}

/** Texte d'une note : « 12,5 », « ABS », « DISP », « B », ou vide. */
export function gradeText(g: {
  state: GradeState | null;
  value: string | null;
  levelCode: string | null;
}): string {
  if (!g.state) return '';
  if (g.state === 'absent') return 'ABS';
  if (g.state === 'exempt') return 'DISP';
  return g.levelCode ?? (g.value ?? '').replace('.', ',');
}

/** Lecture d'une saisie de la grille. */
export function parseGrade(
  text: string,
  levels: boolean,
):
  | { kind: 'clear' }
  | { kind: 'entry'; state: GradeState; value?: string; levelCode?: string }
  | { kind: 'invalid'; message: string } {
  const t = text.trim().toUpperCase();
  if (t === '') return { kind: 'clear' };
  if (t === 'ABS' || t === 'ABSENT') return { kind: 'entry', state: 'absent' };
  if (t === 'DISP') return { kind: 'entry', state: 'exempt' };
  if (levels) return { kind: 'entry', state: 'graded', levelCode: t };
  const n = t.replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(n)) {
    return { kind: 'invalid', message: 'Nombre, ABS ou DISP attendu.' };
  }
  return { kind: 'entry', state: 'graded', value: n };
}

export const fr = (v: string | null | undefined) => (v ?? '').replace('.', ',');

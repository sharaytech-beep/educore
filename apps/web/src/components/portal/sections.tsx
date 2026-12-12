'use client';

import type { StudentDetail } from '@educore/validation';
import { Lock } from 'lucide-react';
import { JustificationsTable } from '@/components/attendance/justifications';
import { StudentAttendance } from '@/components/attendance/student-attendance';
import { StudentResults } from '@/components/deliberations/student-results';
import { StudentIssuedDocuments } from '@/components/documents/student-documents';
import { StudentFinances } from '@/components/finance/student-finances';
import { StudentGrades } from '@/components/grades/student-grades';
import { EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { ChildPicker, useChild } from './shell';

/**
 * Rubriques des portails étudiant et parent. Elles réutilisent les écrans de la fiche étudiant (notes, présences,
 * finances, documents) : mêmes API, même portée côté serveur (l'étudiant ne voit que son dossier, le parent que ses
 * enfants et selon les droits de chaque lien).
 */

export function GradesSection({ studentId }: { studentId: string }) {
  return (
    <div className="space-y-6">
      <StudentResults studentId={studentId} />
      <StudentGrades studentId={studentId} />
    </div>
  );
}

export function AbsencesSection({ studentId }: { studentId: string }) {
  return (
    <div className="space-y-6">
      <StudentAttendance studentId={studentId} />
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-navy">Justificatifs d’absence</h2>
        <JustificationsTable studentId={studentId} />
      </section>
    </div>
  );
}

function WithStudent({
  studentId,
  children,
}: {
  studentId: string;
  children: (student: StudentDetail) => React.ReactNode;
}) {
  const { data, error, loading, reload } = useApi<StudentDetail>(`/students/${studentId}`);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  return data ? <>{children(data)}</> : null;
}

export function FinancesSection({ studentId }: { studentId: string }) {
  return (
    <WithStudent studentId={studentId}>
      {(student) => <StudentFinances student={student} />}
    </WithStudent>
  );
}

export function DocumentsSection({ studentId }: { studentId: string }) {
  return (
    <WithStudent studentId={studentId}>
      {(student) => <StudentIssuedDocuments student={student} />}
    </WithStudent>
  );
}

const RIGHT_LABELS = {
  results: 'les notes et résultats',
  attendance: 'les absences',
  finance: 'la situation financière',
} as const;

/**
 * Parent : rubrique d'un enfant choisi, seulement si le lien l'autorise (module 07, confidentialité de l'étudiant
 * majeur). Sans droit, un message remplace la rubrique.
 */
export function ChildSection({
  right,
  children,
}: {
  right: keyof typeof RIGHT_LABELS | null;
  children: (studentId: string) => React.ReactNode;
}) {
  const child = useChild();
  if (!child) {
    return (
      <EmptyState title="Aucun enfant lié à votre compte">
        Rapprochez-vous de la scolarité de l’établissement.
      </EmptyState>
    );
  }
  return (
    <>
      <ChildPicker />
      {right && !child.rights[right] ? (
        <EmptyState title="Accès non autorisé" icon={<Lock className="size-5" aria-hidden />}>
          Votre lien avec {child.firstName} ne donne pas accès à {RIGHT_LABELS[right]}.
          Rapprochez-vous de la scolarité si nécessaire.
        </EmptyState>
      ) : (
        <div key={child.id}>{children(child.id)}</div>
      )}
    </>
  );
}

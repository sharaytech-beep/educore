'use client';

import type { AssignmentDto, PaginatedResult } from '@educore/validation';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { downloadFile, openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { ClaimsTable } from '@/components/grades/claims';
import { WeekAgenda } from './agenda';
import { CourseMaterials } from './materials';
import {
  AbsencesSection,
  ChildSection,
  DocumentsSection,
  FinancesSection,
  GradesSection,
} from './sections';
import { PortalTitle, usePortal } from './shell';

export type StudentSectionKey = 'notes' | 'absences' | 'finances' | 'documents';

const SECTIONS: Record<
  StudentSectionKey,
  {
    title: string;
    description: string;
    right: 'results' | 'attendance' | 'finance' | null;
    render: (studentId: string) => React.ReactNode;
  }
> = {
  notes: {
    title: 'Notes et résultats',
    description: 'Notes validées, moyennes, résultats publiés et bulletins à télécharger.',
    right: 'results',
    render: (id) => <GradesSection studentId={id} />,
  },
  absences: {
    title: 'Absences et retards',
    description: 'Présences par séance, alertes et justificatifs.',
    right: 'attendance',
    render: (id) => <AbsencesSection studentId={id} />,
  },
  finances: {
    title: 'Finances',
    description:
      'Factures, échéances, paiements et reçus. Ouvrez une facture pour la payer en ligne.',
    right: 'finance',
    render: (id) => <FinancesSection studentId={id} />,
  },
  documents: {
    title: 'Documents',
    description: 'Certificats et attestations délivrés, demandes de documents.',
    right: null,
    render: (id) => <DocumentsSection studentId={id} />,
  },
};

/** Rubrique du portail étudiant (son propre dossier). */
export function StudentSectionPage({ section }: { section: StudentSectionKey }) {
  const { me } = usePortal();
  const s = SECTIONS[section];
  return (
    <>
      <PortalTitle title={s.title} description={s.description} />
      {me.student ? s.render(me.student.id) : <EmptyState title="Aucun dossier étudiant" />}
    </>
  );
}

/** Rubrique du portail parent, pour l'enfant choisi et selon les droits du lien. */
export function GuardianSectionPage({ section }: { section: StudentSectionKey }) {
  const s = SECTIONS[section];
  return (
    <>
      <PortalTitle title={s.title} />
      <ChildSection right={s.right}>{(id) => s.render(id)}</ChildSection>
    </>
  );
}

export function StudentAgendaPage() {
  const { me } = usePortal();
  return (
    <>
      <PortalTitle title="Emploi du temps" />
      {me.student ? (
        <WeekAgenda query={`studentId=${me.student.id}`} show="teacher" />
      ) : (
        <EmptyState title="Aucun dossier étudiant" />
      )}
    </>
  );
}

export function StudentMaterialsPage() {
  return (
    <>
      <PortalTitle title="Cours et supports" description="Documents publiés par vos enseignants." />
      <CourseMaterials />
    </>
  );
}

export function TeacherAgendaPage() {
  const { me } = usePortal();
  return (
    <>
      <PortalTitle title="Emploi du temps" />
      {me.teacher && <WeekAgenda query={`teacherId=${me.teacher.id}`} show="class" />}
    </>
  );
}

export function TeacherMaterialsPage() {
  const { me } = usePortal();
  return (
    <>
      <PortalTitle
        title="Supports de cours"
        description="Visibles par les étudiants de la classe choisie."
      />
      {me.teacher && <CourseMaterials teacherId={me.teacher.id} />}
    </>
  );
}

/** Réclamations des étudiants sur les notes des matières de l'enseignant (D-108). */
export function TeacherClaimsPage() {
  return (
    <>
      <PortalTitle
        title="Réclamations"
        description="Répondez aux réclamations de vos étudiants ; une note corrigée est approuvée par la direction des études."
      />
      <ClaimsTable />
    </>
  );
}

/** Classes de l'enseignant : matières, volume horaire, listes de classe à télécharger. */
export function TeacherClassesPage() {
  const { me } = usePortal();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const { data, error, loading, reload } = useApi<PaginatedResult<AssignmentDto>>(
    me.teacher ? `/teaching-assignments?teacherId=${me.teacher.id}&pageSize=100` : null,
  );
  const classes = useMemo(() => {
    const map = new Map<string, { name: string; subjects: AssignmentDto[] }>();
    for (const a of data?.data ?? []) {
      const entry = map.get(a.classId) ?? { name: a.className, subjects: [] };
      entry.subjects.push(a);
      map.set(a.classId, entry);
    }
    return [...map.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [data]);

  async function list(classId: string, format: 'pdf' | 'xlsx') {
    setBusy(`${classId}:${format}`);
    const path =
      format === 'pdf'
        ? `/students/export.pdf?classId=${classId}&status=active`
        : `/students/export?classId=${classId}&status=active`;
    const result = format === 'pdf' ? await openPdf(path) : await downloadFile(path);
    setBusy(null);
    if (!result.ok) toast.error(result.error.message);
  }

  return (
    <>
      <PortalTitle title="Mes classes" description="Affectations en cours et listes de classe." />
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : classes.length === 0 ? (
        <EmptyState title="Aucune affectation en cours" />
      ) : (
        <div className="space-y-4">
          {classes.map(([classId, c]) => (
            <Card
              key={classId}
              title={c.name}
              actions={
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<Download className="size-4" />}
                    loading={busy === `${classId}:pdf`}
                    onClick={() => void list(classId, 'pdf')}
                  >
                    Liste PDF
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    icon={<FileSpreadsheet className="size-4" />}
                    loading={busy === `${classId}:xlsx`}
                    onClick={() => void list(classId, 'xlsx')}
                  >
                    Excel
                  </Button>
                </>
              }
            >
              <ul className="divide-y divide-line">
                {c.subjects.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium text-navy">{s.subjectName}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {s.done} h / {s.planned} h
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

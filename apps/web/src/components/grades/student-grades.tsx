'use client';

import {
  ASSESSMENT_TYPE_LABELS,
  type PaginatedResult,
  type StudentGradesDto,
  type StudentListItem,
} from '@educore/validation';
import { ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { DateDisplay } from '@/components/ui/display';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { StudentResults } from '@/components/deliberations/student-results';
import { useApi } from '@/lib/use-api';
import { ClaimDialog, ClaimStatusBadge } from './claims';
import { AssessmentStatusBadge, fr, gradeText } from './shared';

/** Onglet « Notes » d'une fiche étudiant : notes par matière et moyenne calculée (évaluations validées). */
export function StudentGrades({ studentId }: { studentId: string }) {
  const { data, error, loading, reload } = useApi<StudentGradesDto>(
    `/students/${studentId}/grades`,
  );
  const toast = useToast();
  const [claiming, setClaiming] = useState<{ id: string; title: string; grade: string } | null>(
    null,
  );
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data || data.subjects.length === 0) {
    return (
      <div className="space-y-4">
        <StudentResults studentId={studentId} />
        <EmptyState icon={<ClipboardList className="size-5" />} title="Aucune note pour l’année">
          Les notes apparaissent ici une fois saisies (et, pour l’étudiant, une fois validées).
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <StudentResults studentId={studentId} />
      {data.subjects.map((s) => (
        <Card key={`${s.className}-${s.subjectId}`} className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-navy">{s.subjectName}</h3>
              <p className="text-sm text-muted">{s.className}</p>
            </div>
            {s.average && (
              <div className="text-right">
                <p className="text-2xl font-semibold text-navy">{fr(s.average.average) || '—'}</p>
                <Badge
                  tone={
                    s.average.status === 'validated'
                      ? 'success'
                      : s.average.status === 'failed'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {s.average.status === 'validated'
                    ? 'Acquise'
                    : s.average.status === 'failed'
                      ? 'Non acquise'
                      : 'Incomplète'}
                </Badge>
              </div>
            )}
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-3 font-medium">Évaluation</th>
                  <th className="px-2 py-2 font-medium">Date</th>
                  <th className="px-2 py-2 font-medium">Barème · coef.</th>
                  <th className="px-2 py-2 text-right font-medium">Note</th>
                  <th className="py-2 pl-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {s.grades.map((g) => (
                  <tr key={g.assessmentId} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3">
                      <p className="font-medium text-navy">{g.title}</p>
                      <p className="text-xs text-muted">
                        {ASSESSMENT_TYPE_LABELS[g.type]} · {g.component}
                        {g.retake ? ' · rattrapage' : ''}
                        {g.comment ? ` · ${g.comment}` : ''}
                      </p>
                    </td>
                    <td className="px-2 py-2">{g.date ? <DateDisplay value={g.date} /> : '—'}</td>
                    <td className="px-2 py-2">
                      {g.scaleLabel} · {fr(g.coefficient)}
                    </td>
                    <td className="px-2 py-2 text-right font-semibold text-navy">
                      {gradeText(g) || '—'}
                    </td>
                    <td className="py-2 pl-3">
                      <AssessmentStatusBadge status={g.status} />
                      {g.claim && (
                        <div className="mt-1 max-w-xs space-y-0.5">
                          <p className="text-xs text-muted">
                            Réclamation : <ClaimStatusBadge status={g.claim.status} />
                          </p>
                          {g.claim.response && (
                            <p className="text-xs text-muted">Réponse : {g.claim.response}</p>
                          )}
                        </div>
                      )}
                      {g.canClaim && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="mt-1"
                          onClick={() =>
                            setClaiming({ id: g.assessmentId, title: g.title, grade: gradeText(g) })
                          }
                        >
                          Réclamer
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {s.average && (
            <p className="text-xs text-muted">
              Moyenne calculée sur les évaluations validées avec la règle « {s.average.ruleName} »
              (version {s.average.ruleVersion}).
            </p>
          )}
        </Card>
      ))}
      {claiming && (
        <ClaimDialog
          assessmentId={claiming.id}
          title={claiming.title}
          grade={claiming.grade}
          onClose={() => setClaiming(null)}
          onDone={() => {
            toast.success('Réclamation envoyée à votre enseignant.');
            setClaiming(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** Espace de l'étudiant (ou du parent) : ses notes validées. */
export function MyGrades() {
  const { data, error, loading, reload } =
    useApi<PaginatedResult<StudentListItem>>('/students?pageSize=20');
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  const students = data?.data ?? [];
  if (students.length === 0) {
    return (
      <EmptyState title="Aucun dossier étudiant lié à votre compte">
        Rapprochez-vous de la scolarité.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-8">
      {students.map((s) => (
        <section key={s.id} className="space-y-4">
          {students.length > 1 && (
            <h2 className="text-lg font-semibold text-navy">
              {s.lastName} {s.firstName}
            </h2>
          )}
          <StudentGrades studentId={s.id} />
        </section>
      ))}
    </div>
  );
}

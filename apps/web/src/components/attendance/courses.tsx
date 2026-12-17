'use client';

import {
  COURSE_TYPE_LABELS,
  type AttendanceCourseDto,
  type ClassDto,
  type PaginatedResult,
} from '@educore/validation';
import { CalendarCheck, CheckCircle2, ChevronRight, Lock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { SummaryLine, frDay, todayIso } from './shared';

/**
 * Liste des séances d'une journée avec l'état de leur appel : « Mes cours du jour » (enseignant) ou interface de
 * surveillance (toutes les classes, filtrable).
 */
export function CourseDay({ mode }: { mode: 'teacher' | 'supervisor' }) {
  const [date, setDate] = useState(todayIso());
  const [classId, setClassId] = useState('');
  const canFilter = useCan('academics.structure.read');
  const classes =
    useApi<PaginatedResult<ClassDto>>(
      mode === 'supervisor' && canFilter ? '/classes?pageSize=100&sort=name' : null,
    ).data?.data ?? [];
  const path =
    mode === 'teacher'
      ? `/attendance/my-courses?date=${date}`
      : `/attendance/day?date=${date}${classId ? `&classId=${classId}` : ''}`;
  const { data, error, loading, reload } = useApi<AttendanceCourseDto[]>(path);
  const now = Date.now();

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-semibold text-navy first-letter:uppercase">{frDay(date)}</h2>
        <div className="filter-row flex flex-wrap items-end gap-3">
          {mode === 'supervisor' && canFilter && (
            <div className="w-48">
              <SelectField
                label="Classe"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">Toutes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectField>
            </div>
          )}
          <div className="w-44">
            <Field
              label="Jour"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
      </div>
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Chargement des séances…" />
      ) : !data || data.length === 0 ? (
        <EmptyState icon={<CalendarCheck className="size-5" />} title="Aucune séance ce jour-là">
          {mode === 'teacher'
            ? 'Vos cours planifiés dans l’emploi du temps apparaissent ici.'
            : 'Les séances planifiées de toutes les classes apparaissent ici.'}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map((c) => {
            const locked = c.locksAt ? new Date(c.locksAt).getTime() <= now : false;
            return (
              <li key={c.session.id}>
                <Link
                  href={`/presences/seance/${c.session.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-surface/60"
                >
                  <span className="w-28 font-medium tabular-nums text-navy">
                    {c.session.startTime}–{c.session.endTime}
                  </span>
                  <span className="min-w-48 flex-1">
                    <span className="block font-medium text-navy">{c.session.subjectName}</span>
                    <span className="text-sm text-muted">
                      {c.session.className} · {COURSE_TYPE_LABELS[c.session.courseType]}
                      {c.session.roomName ? ` · ${c.session.roomName}` : ''}
                      {mode === 'supervisor' ? ` · ${c.session.teacherName}` : ''}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    {c.summary ? (
                      <>
                        <SummaryLine summary={c.summary} />
                        {locked ? (
                          <Badge tone="neutral">
                            <Lock className="mr-1 inline size-3" aria-hidden />
                            Verrouillé
                          </Badge>
                        ) : (
                          <Badge tone="success">
                            <CheckCircle2 className="mr-1 inline size-3" aria-hidden />
                            Appel fait
                          </Badge>
                        )}
                      </>
                    ) : (
                      <Badge tone="warning">Appel à faire</Badge>
                    )}
                    <ChevronRight className="size-4 text-muted" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

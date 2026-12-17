'use client';

import { STUDENT_STATUSES, STUDENT_STATUS_LABELS, type StudentListItem } from '@educore/validation';
import { GraduationCap, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { SelectField } from '@/components/ui/select';
import { BulkAccountsButton } from './bulk-accounts';
import { StudentStatusBadge, frDate, useClasses, usePrograms, useYearOptions } from './shared';

const columns: DataColumn<StudentListItem>[] = [
  {
    key: 'matricule',
    header: 'Matricule',
    sortKey: 'matricule',
    render: (s) => <span className="font-medium text-navy tabular-nums">{s.matricule}</span>,
  },
  {
    key: 'name',
    header: 'Étudiant',
    sortKey: 'lastName',
    render: (s) => (
      <div>
        <p className="font-medium text-navy">
          {s.lastName.toUpperCase()} {s.firstName}
        </p>
        <p className="text-xs text-muted">
          {[s.sex, s.birthDate ? `né(e) le ${frDate(s.birthDate)}` : null]
            .filter(Boolean)
            .join(' · ') || '—'}
        </p>
      </div>
    ),
  },
  {
    key: 'program',
    header: 'Formation',
    render: (s) =>
      s.enrollment ? (
        <div>
          <p>{s.enrollment.programName}</p>
          <p className="text-xs text-muted">{s.enrollment.levelName}</p>
        </div>
      ) : (
        <span className="text-muted">Non inscrit cette année</span>
      ),
  },
  {
    key: 'class',
    header: 'Classe',
    render: (s) =>
      s.enrollment
        ? (s.enrollment.className ?? <span className="font-medium text-warning">À affecter</span>)
        : '—',
  },
  { key: 'phone', header: 'Téléphone', render: (s) => s.phone ?? '—' },
  {
    key: 'status',
    header: 'Statut',
    sortKey: 'status',
    render: (s) => <StudentStatusBadge status={s.status} />,
  },
];

/** Liste des étudiants de la portée de l'utilisateur, filtrée par année, formation, niveau, classe et statut. */
export function StudentsList() {
  const router = useRouter();
  const params = useSearchParams();
  const canCreate = useCan('students.student.create');
  const canExport = useCan('students.export.run');
  const canUpdate = useCan('students.student.update');
  const { years, selected } = useYearOptions();
  const programs = usePrograms();
  const [academicYearId, setYear] = useState(params.get('annee') ?? '');
  const [programId, setProgram] = useState(params.get('formation') ?? '');
  const [levelId, setLevel] = useState('');
  const [classId, setClass] = useState(params.get('classe') ?? '');
  const [status, setStatus] = useState(params.get('statut') ?? '');
  const yearId = academicYearId || selected?.id || '';
  const classes = useClasses(yearId, programId, levelId);
  const program = programs.find((p) => p.id === programId);

  return (
    <DataTable<StudentListItem>
      endpoint="/students"
      exportPath={canExport ? '/students/export' : undefined}
      pdfExportPath={canExport ? '/students/export.pdf' : undefined}
      columns={columns}
      params={{ academicYearId: yearId || undefined, programId, levelId, classId, status }}
      defaultSort="lastName"
      unit="étudiant(s)"
      searchPlaceholder="Nom, matricule, téléphone ou e-mail…"
      onRowClick={(s) => router.push(`/etudiants/${s.id}`)}
      actions={
        canCreate || canUpdate ? (
          <>
            {canUpdate && (
              <BulkAccountsButton
                filters={{
                  academicYearId: yearId || undefined,
                  programId,
                  levelId,
                  classId,
                  status,
                }}
              />
            )}
            {canCreate && (
              <Button
                size="sm"
                icon={<UserPlus className="size-4" />}
                onClick={() => router.push('/etudiants/nouveau')}
              >
                Nouvel étudiant
              </Button>
            )}
          </>
        ) : undefined
      }
      empty={{
        icon: <GraduationCap className="size-5" />,
        title: 'Aucun étudiant',
        description:
          'Les étudiants admis en ligne arrivent ici automatiquement. Vous pouvez aussi créer un dossier ou importer une liste.',
        action: canCreate ? (
          <Link
            href="/etudiants/nouveau"
            className="text-sm font-medium text-primary hover:underline"
          >
            Créer un dossier
          </Link>
        ) : undefined,
      }}
      filters={
        <>
          <div className="w-36">
            <SelectField
              label="Année"
              value={yearId}
              onChange={(e) => {
                setYear(e.target.value);
                setClass('');
              }}
            >
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-52">
            <SelectField
              label="Formation"
              value={programId}
              onChange={(e) => {
                setProgram(e.target.value);
                setLevel('');
                setClass('');
              }}
            >
              <option value="">Toutes</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-36">
            <SelectField
              label="Niveau"
              value={levelId}
              disabled={!program}
              onChange={(e) => {
                setLevel(e.target.value);
                setClass('');
              }}
            >
              <option value="">Tous</option>
              {program?.levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-44">
            <SelectField label="Classe" value={classId} onChange={(e) => setClass(e.target.value)}>
              <option value="">Toutes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-36">
            <SelectField label="Statut" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous</option>
              {STUDENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STUDENT_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        </>
      }
    />
  );
}

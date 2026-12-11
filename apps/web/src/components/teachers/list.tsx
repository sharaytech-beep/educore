'use client';

import {
  TEACHER_STATUSES,
  TEACHER_STATUS_LABELS,
  type TeacherSummaryDto,
} from '@educore/validation';
import { Plus, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { TeacherStatusBadge } from './shared';
import { TeacherFormDialog } from './teacher-form';

/** Corps enseignant : permanents et vacataires, spécialités, compte de connexion. */
export function TeachersList() {
  const router = useRouter();
  const canManage = useCan('teachers.teacher.manage');
  const [status, setStatus] = useState('');
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);

  const columns: DataColumn<TeacherSummaryDto>[] = [
    {
      key: 'name',
      header: 'Enseignant',
      sortKey: 'lastName',
      render: (t) => (
        <div>
          <p className="font-medium text-navy">
            {t.fullName}
            {t.archivedAt && (
              <span className="ml-2">
                <Badge>Archivé</Badge>
              </span>
            )}
          </p>
          <p className="text-xs text-muted">
            {[t.employeeNumber, t.email].filter(Boolean).join(' · ') || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      sortKey: 'status',
      render: (t) => <TeacherStatusBadge status={t.status} />,
    },
    {
      key: 'specialties',
      header: 'Spécialités',
      render: (t) =>
        t.specialties.length ? (
          <span className="text-sm">{t.specialties.join(', ')}</span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'department',
      header: 'Département',
      render: (t) => t.departmentName ?? <span className="text-muted">—</span>,
    },
    {
      key: 'account',
      header: 'Compte',
      render: (t) =>
        t.hasAccount ? <Badge tone="success">Actif</Badge> : <Badge>Sans compte</Badge>,
    },
  ];

  return (
    <>
      <DataTable<TeacherSummaryDto>
        endpoint="/teachers"
        columns={columns}
        params={{ status, includeArchived: archived ? 'true' : undefined }}
        defaultSort="lastName"
        unit="enseignant(s)"
        searchPlaceholder="Nom, e-mail, matricule…"
        onRowClick={(t) => router.push(`/enseignants/${t.id}`)}
        actions={
          canManage && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              Nouvel enseignant
            </Button>
          )
        }
        filters={
          <div className="flex items-end gap-4">
            <div className="w-40">
              <SelectField
                label="Statut"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">Tous</option>
                {TEACHER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {TEACHER_STATUS_LABELS[s]}
                  </option>
                ))}
              </SelectField>
            </div>
            <CheckboxField label="Inclure les archivés" checked={archived} onChange={setArchived} />
          </div>
        }
        empty={{
          icon: <Users className="size-5" />,
          title: 'Aucun enseignant',
          description:
            'Ajoutez les enseignants permanents et vacataires, puis affectez-leur des matières dans les classes.',
        }}
      />
      {creating && (
        <TeacherFormDialog
          open
          onClose={() => setCreating(false)}
          onSaved={(t) => router.push(`/enseignants/${t.id}`)}
        />
      )}
    </>
  );
}

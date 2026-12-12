'use client';

import {
  INTERNSHIP_STATUS_LABELS,
  INTERNSHIP_STATUSES,
  type InternshipDto,
} from '@educore/validation';
import { Briefcase, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { FilterSelect } from '@/components/ui/filter-select';
import { frDate, InternshipDialog, StatusBadge } from './common';

/** Liste des stages (filtres serveur) ; création réservée au responsable des stages. */
export function InternshipsList({ basePath = '/stages' }: { basePath?: string }) {
  const router = useRouter();
  const canManage = useCan('internships.internship.manage');
  const withUnits = useCan('health.facility.manage');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [reload, setReload] = useState(0);

  const columns: DataColumn<InternshipDto>[] = [
    {
      key: 'student',
      header: 'Étudiant',
      render: (r) => (
        <div>
          <p className="font-medium text-navy">
            {r.student.lastName} {r.student.firstName}
          </p>
          <p className="text-xs text-muted">
            {r.student.matricule}
            {r.className ? ` · ${r.className}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'place',
      header: 'Lieu',
      render: (r) => (
        <div>
          <p className="text-navy">{r.organization.name}</p>
          {r.careUnit && <p className="text-xs text-muted">{r.careUnit.name}</p>}
        </div>
      ),
    },
    { key: 'title', header: 'Stage', render: (r) => r.title },
    {
      key: 'dates',
      header: 'Dates',
      render: (r) => (
        <span className="whitespace-nowrap">
          {frDate(r.startDate)} → {frDate(r.endDate)}
        </span>
      ),
    },
    { key: 'supervisor', header: 'Encadreur', render: (r) => r.supervisor?.name ?? '—' },
    { key: 'status', header: 'Statut', render: (r) => <StatusBadge status={r.status} /> },
  ];

  return (
    <>
      <DataTable
        endpoint="/internships"
        columns={columns}
        params={{ status: status || undefined }}
        unit="stage(s)"
        reloadKey={reload}
        searchPlaceholder="Étudiant, matricule, lieu…"
        onRowClick={(r) => router.push(`${basePath}/${r.id}`)}
        filters={
          <FilterSelect label="Statut" value={status} onChange={setStatus}>
            <option value="">Tous les statuts</option>
            {INTERNSHIP_STATUSES.map((s) => (
              <option key={s} value={s}>
                {INTERNSHIP_STATUS_LABELS[s]}
              </option>
            ))}
          </FilterSelect>
        }
        actions={
          canManage ? (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Nouveau stage
            </Button>
          ) : undefined
        }
        empty={{
          icon: <Briefcase className="size-6" />,
          title: 'Aucun stage',
          description: canManage
            ? 'Enregistrez un partenaire, puis créez le premier stage.'
            : 'Aucun stage ne vous concerne pour l’instant.',
        }}
      />
      {creating && (
        <InternshipDialog
          open
          withUnits={withUnits}
          onClose={() => setCreating(false)}
          onSaved={(row) => {
            setCreating(false);
            setReload((n) => n + 1);
            router.push(`${basePath}/${row.id}`);
          }}
        />
      )}
    </>
  );
}

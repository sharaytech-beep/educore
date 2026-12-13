'use client';

import {
  EMPLOYEE_STATUSES,
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_CONTRACT_TYPE_LABELS,
  type EmployeeRowDto,
  type HrPositionDto,
} from '@educore/validation';
import { Plus, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { FilterSelect } from '@/components/ui/filter-select';
import { useApi } from '@/lib/use-api';
import { EmployeeDialog, EmployeeStatusBadge, frDate } from './common';

/** Liste du personnel : recherche, filtres serveur, export Excel ; création réservée à la gestion RH. */
export function EmployeesList() {
  const router = useRouter();
  const canManage = useCan('hr.employee.manage');
  const positions = useApi<HrPositionDto[]>('/hr/positions');
  const [status, setStatus] = useState('active');
  const [positionId, setPositionId] = useState('');
  const [creating, setCreating] = useState(false);

  const columns: DataColumn<EmployeeRowDto>[] = [
    {
      key: 'name',
      header: 'Employé',
      sortKey: 'lastName',
      render: (r) => (
        <div>
          <p className="font-medium text-navy">
            {r.lastName} {r.firstName}
          </p>
          <p className="text-xs text-muted">{r.employeeNumber}</p>
        </div>
      ),
    },
    {
      key: 'position',
      header: 'Poste',
      render: (r) => (
        <div>
          <p className="text-navy">{r.positionTitle ?? '—'}</p>
          {r.departmentName && <p className="text-xs text-muted">{r.departmentName}</p>}
        </div>
      ),
    },
    {
      key: 'contract',
      header: 'Contrat',
      render: (r) =>
        r.contractType ? (
          EMPLOYMENT_CONTRACT_TYPE_LABELS[r.contractType]
        ) : (
          <span className="text-muted">Aucun en cours</span>
        ),
    },
    { key: 'hireDate', header: 'Embauche', sortKey: 'hireDate', render: (r) => frDate(r.hireDate) },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div className="text-xs">
          <p className="text-navy">{r.phone ?? '—'}</p>
          {r.email && <p className="text-muted">{r.email}</p>}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Statut',
      sortKey: 'status',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <EmployeeStatusBadge status={r.status} />
          {r.onLeaveToday && <Badge tone="info">En congé</Badge>}
        </div>
      ),
    },
  ];

  const params = { status: status || undefined, positionId: positionId || undefined };
  return (
    <>
      <DataTable
        endpoint="/hr/employees"
        exportPath="/hr/employees/export"
        columns={columns}
        params={params}
        unit="employé(s)"
        searchPlaceholder="Nom, matricule, e-mail…"
        onRowClick={(r) => router.push(`/rh/${r.id}`)}
        filters={
          <>
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              {EMPLOYEE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EMPLOYEE_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Poste" value={positionId} onChange={setPositionId}>
              <option value="">Tous les postes</option>
              {positions.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </FilterSelect>
          </>
        }
        actions={
          canManage ? (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Nouvel employé
            </Button>
          ) : undefined
        }
        empty={{
          icon: <Users className="size-6" />,
          title: 'Aucun employé',
          description: canManage
            ? 'Créez la première fiche du personnel administratif ou enseignant.'
            : 'Aucune fiche ne correspond à ces filtres.',
        }}
      />
      {creating && (
        <EmployeeDialog
          onClose={() => setCreating(false)}
          onSaved={(row) => {
            setCreating(false);
            router.push(`/rh/${row.id}`);
          }}
        />
      )}
    </>
  );
}

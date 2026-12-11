'use client';

import type { AuditLogDto, PaginatedResult, UserListItem } from '@educore/validation';
import { ScrollText } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { FilterSelect } from '@/components/ui/filter-select';
import { Card } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';

const ENTITIES: Record<string, string> = {
  institution: 'Établissement',
  user: 'Utilisateur',
  role: 'Rôle',
  invitation: 'Invitation',
  session: 'Session',
  campus: 'Campus',
  department: 'Département',
  room: 'Salle',
  academic_year: 'Année académique',
  academic_period: 'Période',
  signatory: 'Signataire',
  numbering_sequence: 'Numérotation',
  module: 'Module',
};

function Json({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <p className="text-sm text-muted">—</p>;
  return (
    <pre className="scroll-thin max-h-64 overflow-auto rounded-lg bg-surface p-3 text-xs text-navy">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

/** Journal d'audit filtrable : utilisateur, action, élément, période ; détail avant / après. */
export function AuditLog() {
  const canListUsers = useCan('users.user.read');
  const users = useApi<PaginatedResult<UserListItem>>(
    canListUsers ? '/users?pageSize=100&sort=lastName' : null,
  );
  const [actor, setActor] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<AuditLogDto | null>(null);

  const columns: DataColumn<AuditLogDto>[] = [
    {
      key: 'date',
      header: 'Date',
      className: 'whitespace-nowrap',
      render: (a) => <DateDisplay value={a.createdAt} withTime />,
    },
    {
      key: 'action',
      header: 'Opération',
      render: (a) => (
        <span>
          <span className="block font-medium text-navy">{a.label}</span>
          <span className="block font-mono text-[11px] text-muted">{a.action}</span>
        </span>
      ),
    },
    { key: 'entity', header: 'Élément', render: (a) => ENTITIES[a.entityType] ?? a.entityType },
    {
      key: 'actor',
      header: 'Auteur',
      render: (a) => a.actor?.name ?? <span className="text-muted">Système</span>,
    },
    {
      key: 'ip',
      header: 'Adresse IP',
      render: (a) => <span className="text-muted">{a.ip ?? '—'}</span>,
    },
  ];

  const dateInput =
    'h-10 rounded-lg border border-line bg-white px-3 text-sm text-navy shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';

  return (
    <Card>
      <DataTable
        endpoint="/audit-logs"
        columns={columns}
        unit="opération(s)"
        searchPlaceholder="Action, type d’élément ou identifiant…"
        params={{
          actorUserId: actor || undefined,
          entityType: entity || undefined,
          from: from || undefined,
          to: to || undefined,
        }}
        onRowClick={setOpen}
        filters={
          <>
            {canListUsers && (
              <FilterSelect label="Filtrer par auteur" value={actor} onChange={setActor}>
                <option value="">Tous les auteurs</option>
                {users.data?.data.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.firstName} {u.lastName}
                  </option>
                ))}
              </FilterSelect>
            )}
            <FilterSelect label="Filtrer par élément" value={entity} onChange={setEntity}>
              <option value="">Tous les éléments</option>
              {Object.entries(ENTITIES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </FilterSelect>
            <label className="flex items-center gap-2 text-sm text-muted">
              Du
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className={dateInput}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              au
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className={dateInput}
              />
            </label>
          </>
        }
        empty={{
          icon: <ScrollText className="size-6" />,
          title: 'Aucune opération enregistrée',
        }}
      />
      <Dialog open={open !== null} onClose={() => setOpen(null)} title={open?.label ?? ''} wide>
        {open && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-muted">Date</dt>
                <dd className="text-navy">
                  <DateDisplay value={open.createdAt} withTime />
                </dd>
              </div>
              <div>
                <dt className="text-muted">Auteur</dt>
                <dd className="text-navy">{open.actor?.name ?? 'Système'}</dd>
              </div>
              <div>
                <dt className="text-muted">Élément</dt>
                <dd className="text-navy">
                  {ENTITIES[open.entityType] ?? open.entityType}
                  {open.entityId && (
                    <span className="block font-mono text-xs text-muted">{open.entityId}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Adresse IP</dt>
                <dd className="text-navy">{open.ip ?? '—'}</dd>
              </div>
            </dl>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-1 font-medium text-navy">Avant</p>
                <Json value={open.before} />
              </div>
              <div>
                <p className="mb-1 font-medium text-navy">Après</p>
                <Json value={open.after} />
              </div>
            </div>
          </div>
        )}
      </Dialog>
    </Card>
  );
}

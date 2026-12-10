'use client';

import {
  ROOM_TYPES,
  ROOM_TYPE_LABELS,
  type PaginatedResult,
  type RoomDto,
} from '@educore/validation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EntityForm, nullsToEmpty, useCampusOptions } from './campuses';
import { ListToolbar, useListQuery } from './list-toolbar';
import { RowActions } from './row-actions';

const emptyRoom = {
  campusId: '',
  building: '',
  name: '',
  type: 'classroom',
  capacity: '' as string | number,
};

export function Rooms() {
  const canManage = useCan('institution.room.manage');
  const campuses = useCampusOptions();
  const [campusId, setCampusId] = useState('');
  const [type, setType] = useState('');
  const list = useListQuery({ campusId, type });
  const { data, error, loading, reload } = useApi<PaginatedResult<RoomDto>>(`/rooms?${list.query}`);
  const [editing, setEditing] = useState<RoomDto | 'new' | null>(null);

  return (
    <Card className="space-y-4">
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher une salle ou un bâtiment…"
        includeArchived={list.includeArchived}
        onIncludeArchived={list.setIncludeArchived}
        actions={
          canManage && (
            <Button
              onClick={() => setEditing('new')}
              disabled={campuses.length === 0}
              title={campuses.length === 0 ? 'Créez d’abord un campus' : undefined}
            >
              Nouvelle salle
            </Button>
          )
        }
      >
        <div className="w-48">
          <SelectField
            label="Campus"
            value={campusId}
            onChange={(e) => {
              setCampusId(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Tous</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="w-48">
          <SelectField
            label="Type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Tous</option>
            {ROOM_TYPES.map((t) => (
              <option key={t} value={t}>
                {ROOM_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
        </div>
      </ListToolbar>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Aucune salle">
          {campuses.length === 0 ? 'Créez d’abord un campus.' : 'Aucune salle pour ces critères.'}
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Salle</th>
                  <th className="px-3 py-2 font-medium">Bâtiment</th>
                  <th className="px-3 py-2 font-medium">Campus</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 text-right font-medium">Capacité</th>
                  {canManage && <th className="px-3 py-2" />}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.data.map((r) => (
                  <tr key={r.id} className={r.archivedAt ? 'text-muted' : ''}>
                    <td className="px-3 py-2">
                      <span className="font-medium">{r.name}</span>{' '}
                      {r.archivedAt && <Badge>Archivée</Badge>}
                    </td>
                    <td className="px-3 py-2">{r.building ?? '—'}</td>
                    <td className="px-3 py-2">{r.campusName}</td>
                    <td className="px-3 py-2">{ROOM_TYPE_LABELS[r.type]}</td>
                    <td className="px-3 py-2 text-right">{r.capacity} places</td>
                    {canManage && (
                      <td className="px-3 py-2">
                        <RowActions
                          basePath="/rooms"
                          id={r.id}
                          label={r.name}
                          archived={r.archivedAt !== null}
                          onEdit={() => setEditing(r)}
                          onDone={reload}
                        />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination meta={data.meta} onPage={list.setPage} unit="salle(s)" />
        </>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvelle salle' : 'Modifier la salle'}
      >
        {editing !== null && (
          <EntityForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={
              editing === 'new'
                ? { ...emptyRoom, campusId: campusId || campuses[0]?.id || '' }
                : { ...emptyRoom, ...nullsToEmpty(editing) }
            }
            path={editing === 'new' ? '/rooms' : `/rooms/${editing.id}`}
            method={editing === 'new' ? 'POST' : 'PATCH'}
            transform={(f) => ({
              campusId: f.campusId,
              building: f.building,
              name: f.name,
              type: f.type,
              capacity: f.capacity === '' ? undefined : Number(f.capacity),
            })}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
            render={(form, set, error) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label="Campus *"
                  value={form.campusId}
                  onChange={(e) => set('campusId', e.target.value)}
                  error={fieldError(error, 'campusId')}
                >
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
                <Field
                  label="Bâtiment"
                  value={form.building}
                  onChange={(e) => set('building', e.target.value)}
                  error={fieldError(error, 'building')}
                />
                <Field
                  label="Nom de la salle *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(error, 'name')}
                />
                <SelectField
                  label="Type *"
                  value={form.type}
                  onChange={(e) => set('type', e.target.value)}
                  error={fieldError(error, 'type')}
                >
                  {ROOM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ROOM_TYPE_LABELS[t]}
                    </option>
                  ))}
                </SelectField>
                <Field
                  label="Capacité (places) *"
                  type="number"
                  min={1}
                  max={10000}
                  value={String(form.capacity)}
                  onChange={(e) => set('capacity', e.target.value)}
                  error={fieldError(error, 'capacity')}
                />
              </div>
            )}
          />
        )}
      </Dialog>
    </Card>
  );
}

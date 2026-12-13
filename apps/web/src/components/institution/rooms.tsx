'use client';

import {
  ROOM_TYPES,
  ROOM_TYPE_LABELS,
  floorLabel,
  type BuildingDto,
  type PaginatedResult,
  type RoomDto,
} from '@educore/validation';
import { DoorOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EntityForm, nullsToEmpty, useCampusOptions } from './campuses';
import { ListToolbar, useListQuery } from './list-toolbar';
import { Buildings, useBuildings } from './buildings';
import { RowActions } from './row-actions';

const emptyRoom = {
  campusId: '',
  buildingId: '',
  floor: '',
  name: '',
  type: 'classroom',
  capacity: '' as string | number,
};

/** Niveaux proposés pour un bâtiment : deux sous-sols, puis du rez-de-chaussée au dernier étage. */
function floorOptions(building: BuildingDto | undefined): number[] {
  const top = (building?.floors ?? 1) - 1;
  return [-2, -1, ...Array.from({ length: top + 1 }, (_, i) => i)];
}

/** Bâtiments puis salles : la page « Salles » de l'établissement. */
export function RoomsAndBuildings() {
  const [version, setVersion] = useState(0);
  return (
    <div className="space-y-6">
      <Buildings onChange={() => setVersion((v) => v + 1)} />
      <Rooms key={version} />
    </div>
  );
}

export function Rooms() {
  const buildings = useBuildings();
  const canManage = useCan('institution.room.manage');
  const campuses = useCampusOptions();
  const [campusId, setCampusId] = useState('');
  const [type, setType] = useState('');
  const list = useListQuery({ campusId, type });
  const { data, error, loading, reload } = useApi<PaginatedResult<RoomDto>>(`/rooms?${list.query}`);
  const [editing, setEditing] = useState<RoomDto | 'new' | null>(null);

  return (
    <Card
      title="Salles"
      description="Salles de cours, amphithéâtres, laboratoires : elles serviront aux emplois du temps."
      className="space-y-4"
    >
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher une salle ou un bâtiment…"
        includeArchived={list.includeArchived}
        onIncludeArchived={list.setIncludeArchived}
        actions={
          canManage && (
            <Button
              icon={<Plus className="size-4" />}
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
        <EmptyState title="Aucune salle" icon={<DoorOpen className="size-5" />}>
          {campuses.length === 0 ? 'Créez d’abord un campus.' : 'Aucune salle pour ces critères.'}
        </EmptyState>
      ) : (
        <>
          <Table>
            <THead>
              <Tr>
                <Th>Salle</Th>
                <Th>Bâtiment</Th>
                <Th>Campus</Th>
                <Th>Type</Th>
                <Th align="right">Capacité</Th>
                {canManage && <Th />}
              </Tr>
            </THead>
            <tbody>
              {data.data.map((r) => (
                <Tr key={r.id} muted={r.archivedAt !== null}>
                  <Td>
                    <span className="font-medium">{r.name}</span>{' '}
                    {r.archivedAt && <Badge>Archivée</Badge>}
                  </Td>
                  <Td>
                    {r.building ?? '—'}
                    {r.floor !== null && (
                      <span className="block text-xs text-muted">{floorLabel(r.floor)}</span>
                    )}
                  </Td>
                  <Td>{r.campusName}</Td>
                  <Td>{ROOM_TYPE_LABELS[r.type]}</Td>
                  <Td align="right">
                    <span className="font-medium text-navy">{r.capacity}</span>{' '}
                    <span className="text-muted">places</span>
                  </Td>
                  {canManage && (
                    <Td>
                      <RowActions
                        basePath="/rooms"
                        id={r.id}
                        label={r.name}
                        archived={r.archivedAt !== null}
                        onEdit={() => setEditing(r)}
                        onDone={reload}
                      />
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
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
                : {
                    ...emptyRoom,
                    ...nullsToEmpty(editing),
                    floor: editing.floor === null ? '' : String(editing.floor),
                  }
            }
            path={editing === 'new' ? '/rooms' : `/rooms/${editing.id}`}
            method={editing === 'new' ? 'POST' : 'PATCH'}
            transform={(f) => ({
              campusId: f.campusId,
              buildingId: f.buildingId || null,
              floor: f.buildingId && f.floor !== '' ? Number(f.floor) : null,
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
                  onChange={(e) => {
                    set('campusId', e.target.value);
                    set('buildingId', '');
                    set('floor', '');
                  }}
                  error={fieldError(error, 'campusId')}
                >
                  {campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label="Bâtiment"
                  value={form.buildingId}
                  onChange={(e) => {
                    set('buildingId', e.target.value);
                    set('floor', e.target.value ? '0' : '');
                  }}
                  error={fieldError(error, 'buildingId')}
                >
                  <option value="">Aucun bâtiment</option>
                  {(buildings.data ?? [])
                    .filter(
                      (b) =>
                        b.campusId === form.campusId &&
                        (b.archivedAt === null || b.id === form.buildingId),
                    )
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </SelectField>
                {form.buildingId && (
                  <SelectField
                    label="Étage"
                    value={form.floor}
                    onChange={(e) => set('floor', e.target.value)}
                    error={fieldError(error, 'floor')}
                  >
                    {floorOptions(buildings.data?.find((b) => b.id === form.buildingId)).map(
                      (n) => (
                        <option key={n} value={String(n)}>
                          {floorLabel(n)}
                        </option>
                      ),
                    )}
                  </SelectField>
                )}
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

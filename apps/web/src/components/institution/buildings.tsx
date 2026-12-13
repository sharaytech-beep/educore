'use client';

import type { BuildingDto } from '@educore/validation';
import { Building, Plus } from 'lucide-react';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EntityForm, useCampusOptions } from './campuses';
import { RowActions } from './row-actions';

const emptyBuilding = { campusId: '', name: '', floors: '1' as string, description: '' };

/** Liste des bâtiments, avec archivage ; les salles s'y rattachent par étage. */
export function useBuildings(includeArchived = false) {
  return useApi<BuildingDto[]>(`/buildings${includeArchived ? '?includeArchived=true' : ''}`);
}

/**
 * Bâtiments de chaque campus (module 23b) : nom, nombre de niveaux, salles rattachées. Un bâtiment qui a des
 * salles ne se supprime pas : on l'archive.
 */
export function Buildings({ onChange }: { onChange: () => void }) {
  const canManage = useCan('institution.room.manage');
  const campuses = useCampusOptions();
  const [includeArchived, setIncludeArchived] = useState(false);
  const { data, error, loading, reload } = useBuildings(includeArchived);
  const [editing, setEditing] = useState<BuildingDto | 'new' | null>(null);
  const done = () => {
    reload();
    onChange();
  };

  return (
    <Card
      title="Bâtiments"
      description="Chaque salle peut être rattachée à un bâtiment et à un étage ; l’inventaire du matériel s’y appuie."
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="size-4 accent-primary"
          />
          Afficher les bâtiments archivés
        </label>
        {canManage && (
          <Button
            icon={<Plus className="size-4" />}
            onClick={() => setEditing('new')}
            disabled={campuses.length === 0}
            title={campuses.length === 0 ? 'Créez d’abord un campus' : undefined}
          >
            Nouveau bâtiment
          </Button>
        )}
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucun bâtiment" icon={<Building className="size-5" />}>
          Créez les bâtiments de vos campus pour y placer les salles par étage.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Bâtiment</Th>
              <Th>Campus</Th>
              <Th align="right">Niveaux</Th>
              <Th align="right">Salles</Th>
              {canManage && <Th />}
            </Tr>
          </THead>
          <tbody>
            {data.map((b) => (
              <Tr key={b.id} muted={b.archivedAt !== null}>
                <Td>
                  <span className="font-medium">{b.name}</span>{' '}
                  {b.archivedAt && <Badge>Archivé</Badge>}
                  {b.description && <p className="text-xs text-muted">{b.description}</p>}
                </Td>
                <Td>{b.campusName}</Td>
                <Td align="right">{b.floors === 1 ? 'Plain-pied' : `R+${b.floors - 1}`}</Td>
                <Td align="right">
                  <span className="font-medium text-navy">{b.roomCount}</span>
                </Td>
                {canManage && (
                  <Td>
                    <RowActions
                      basePath="/buildings"
                      id={b.id}
                      label={b.name}
                      archived={b.archivedAt !== null}
                      onEdit={() => setEditing(b)}
                      onDone={done}
                    />
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouveau bâtiment' : 'Modifier le bâtiment'}
      >
        {editing !== null && (
          <EntityForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={
              editing === 'new'
                ? { ...emptyBuilding, campusId: campuses[0]?.id ?? '' }
                : {
                    campusId: editing.campusId,
                    name: editing.name,
                    floors: String(editing.floors),
                    description: editing.description ?? '',
                  }
            }
            path={editing === 'new' ? '/buildings' : `/buildings/${editing.id}`}
            method={editing === 'new' ? 'POST' : 'PATCH'}
            transform={(f) => ({
              campusId: f.campusId,
              name: f.name,
              floors: f.floors === '' ? undefined : Number(f.floors),
              description: f.description,
            })}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              done();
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
                  label="Nom du bâtiment *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(error, 'name')}
                />
                <Field
                  label="Nombre de niveaux (rez-de-chaussée compris) *"
                  type="number"
                  min={1}
                  max={100}
                  value={form.floors}
                  onChange={(e) => set('floors', e.target.value)}
                  error={fieldError(error, 'floors')}
                />
                <div className="sm:col-span-2">
                  <TextArea
                    label="Description"
                    value={form.description}
                    onChange={(v) => set('description', v)}
                    error={fieldError(error, 'description')}
                  />
                </div>
              </div>
            )}
          />
        )}
      </Dialog>
    </Card>
  );
}

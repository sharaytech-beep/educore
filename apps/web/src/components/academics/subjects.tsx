'use client';

import {
  COURSE_TYPES,
  COURSE_TYPE_LABELS,
  type CourseType,
  type PaginatedResult,
  type SubjectDto,
} from '@educore/validation';
import { Download, Library, Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EntityForm } from '@/components/institution/campuses';
import { ListToolbar, useListQuery } from '@/components/institution/list-toolbar';
import { RowActions } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { fieldError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { frNumber } from './shared';

const emptySubject = {
  code: '',
  name: '',
  description: '',
  defaultHours: '' as string | number,
  defaultCoefficient: '' as string | number,
  defaultCredits: '' as string | number,
};

const numberOrNull = (v: string | number) =>
  v === '' ? null : Number(String(v).replace(',', '.'));

/** Catalogue des matières de l'établissement ; les maquettes en reprennent les valeurs, puis les figent. */
export function SubjectsCatalog() {
  const canManage = useCan('academics.structure.manage');
  const toast = useToast();
  const params = useSearchParams();
  const [courseType, setCourseType] = useState('');
  const list = useListQuery({ courseType, sort: 'name' });
  const { setSearch } = list;
  useEffect(() => {
    const q = params.get('q');
    if (q) setSearch(q);
  }, [params, setSearch]);
  const { data, error, loading, reload } = useApi<PaginatedResult<SubjectDto>>(
    `/subjects?${list.query}`,
  );
  const [editing, setEditing] = useState<SubjectDto | 'new' | null>(null);
  const [types, setTypes] = useState<CourseType[]>([]);
  const [exporting, setExporting] = useState(false);

  function open(target: SubjectDto | 'new') {
    setTypes(target === 'new' ? ['lecture'] : target.courseTypes);
    setEditing(target);
  }

  async function exportXlsx() {
    setExporting(true);
    const result = await downloadFile(`/subjects/export?${list.query}`);
    setExporting(false);
    if (!result.ok) toast.error(result.error.message);
  }

  return (
    <Card
      title="Catalogue des matières"
      description="Matières (éléments constitutifs) avec leurs valeurs par défaut. Modifier le catalogue ne change pas les maquettes existantes."
      className="space-y-4"
    >
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher par code ou intitulé…"
        includeArchived={list.includeArchived}
        onIncludeArchived={list.setIncludeArchived}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Download className="size-4" />}
              loading={exporting}
              onClick={() => void exportXlsx()}
            >
              Exporter (Excel)
            </Button>
            {canManage && (
              <Button icon={<Plus className="size-4" />} onClick={() => open('new')}>
                Nouvelle matière
              </Button>
            )}
          </>
        }
      >
        <div className="w-52">
          <SelectField
            label="Type de cours"
            value={courseType}
            onChange={(e) => {
              setCourseType(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Tous</option>
            {COURSE_TYPES.map((t) => (
              <option key={t} value={t}>
                {COURSE_TYPE_LABELS[t]}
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
        <EmptyState title="Aucune matière" icon={<Library className="size-5" />}>
          {list.search
            ? 'Aucune matière ne correspond à la recherche.'
            : 'Ajoutez les matières enseignées dans l’établissement.'}
        </EmptyState>
      ) : (
        <>
          <Table>
            <THead>
              <Tr>
                <Th>Code</Th>
                <Th>Intitulé</Th>
                <Th>Types de cours</Th>
                <Th align="right">Volume</Th>
                <Th align="right">Coef.</Th>
                <Th align="right">Crédits</Th>
                <Th align="right">Maquettes</Th>
                {canManage && <Th />}
              </Tr>
            </THead>
            <tbody>
              {data.data.map((s) => (
                <Tr key={s.id} muted={s.archivedAt !== null}>
                  <Td>
                    <span className="font-medium text-navy">{s.code}</span>
                  </Td>
                  <Td>
                    {s.name} {s.archivedAt && <Badge>Archivée</Badge>}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {s.courseTypes.map((t) => (
                        <Badge key={t} tone="info">
                          {COURSE_TYPE_LABELS[t]}
                        </Badge>
                      ))}
                    </div>
                  </Td>
                  <Td align="right">{s.defaultHours === null ? '—' : `${s.defaultHours} h`}</Td>
                  <Td align="right">{frNumber(s.defaultCoefficient)}</Td>
                  <Td align="right">{s.defaultCredits ?? '—'}</Td>
                  <Td align="right">{s.usageCount}</Td>
                  {canManage && (
                    <Td>
                      <RowActions
                        basePath="/subjects"
                        id={s.id}
                        label={s.name}
                        archived={s.archivedAt !== null}
                        onEdit={() => open(s)}
                        onDone={reload}
                        canDelete={false}
                      />
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={data.meta} onPage={list.setPage} unit="matière(s)" />
        </>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvelle matière' : 'Modifier la matière'}
        wide
      >
        {editing !== null && (
          <EntityForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={
              editing === 'new'
                ? emptySubject
                : {
                    code: editing.code,
                    name: editing.name,
                    description: editing.description ?? '',
                    defaultHours: editing.defaultHours ?? '',
                    defaultCoefficient: editing.defaultCoefficient ?? '',
                    defaultCredits: editing.defaultCredits ?? '',
                  }
            }
            path={editing === 'new' ? '/subjects' : `/subjects/${editing.id}`}
            method={editing === 'new' ? 'POST' : 'PATCH'}
            transform={(f) => ({
              code: f.code,
              name: f.name,
              description: f.description,
              courseTypes: types,
              defaultHours: numberOrNull(f.defaultHours),
              defaultCoefficient: numberOrNull(f.defaultCoefficient),
              defaultCredits: numberOrNull(f.defaultCredits),
            })}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
            render={(form, set, error) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Code *"
                  value={form.code}
                  onChange={(e) => set('code', e.target.value)}
                  error={fieldError(error, 'code')}
                />
                <Field
                  label="Intitulé *"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  error={fieldError(error, 'name')}
                />
                <div className="sm:col-span-2">
                  <Field
                    label="Description"
                    value={form.description}
                    onChange={(e) => set('description', e.target.value)}
                    error={fieldError(error, 'description')}
                  />
                </div>
                <fieldset className="sm:col-span-2">
                  <legend className="mb-2 text-sm font-medium text-navy">Types de cours</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {COURSE_TYPES.map((t) => (
                      <CheckboxField
                        key={t}
                        label={COURSE_TYPE_LABELS[t]}
                        checked={types.includes(t)}
                        onChange={(on) =>
                          setTypes((cur) => (on ? [...cur, t] : cur.filter((x) => x !== t)))
                        }
                      />
                    ))}
                  </div>
                </fieldset>
                <Field
                  label="Volume horaire (h)"
                  type="number"
                  min={0}
                  value={String(form.defaultHours)}
                  onChange={(e) => set('defaultHours', e.target.value)}
                  error={fieldError(error, 'defaultHours')}
                />
                <Field
                  label="Coefficient"
                  inputMode="decimal"
                  value={String(form.defaultCoefficient)}
                  onChange={(e) => set('defaultCoefficient', e.target.value)}
                  error={fieldError(error, 'defaultCoefficient')}
                />
                <Field
                  label="Crédits"
                  type="number"
                  min={0}
                  value={String(form.defaultCredits)}
                  onChange={(e) => set('defaultCredits', e.target.value)}
                  error={fieldError(error, 'defaultCredits')}
                />
              </div>
            )}
          />
        )}
      </Dialog>
    </Card>
  );
}

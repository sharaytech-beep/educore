'use client';

import type { ClassDto, PaginatedResult, ProgramDetail } from '@educore/validation';
import { Plus, Users } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EntityForm, useCampusOptions } from '@/components/institution/campuses';
import { ListToolbar, useListQuery } from '@/components/institution/list-toolbar';
import { RowActions } from '@/components/institution/row-actions';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { programOptions, useAcademicTree, useYearOptions } from './shared';

/** Classes (groupes) d'une année : formation, niveau, spécialité, campus, capacité. */
export function ClassesList() {
  const canManage = useCan('academics.structure.manage');
  const params = useSearchParams();
  const { years, selected, loaded } = useYearOptions();
  const tree = useAcademicTree();
  const programs = programOptions(tree.data);
  const [yearId, setYearId] = useState(params.get('annee') ?? '');
  const [programId, setProgramId] = useState('');
  useEffect(() => {
    if (!yearId && selected) setYearId(selected.id);
  }, [selected, yearId]);
  const list = useListQuery({ academicYearId: yearId, programId, sort: 'name' });
  const { data, error, loading, reload } = useApi<PaginatedResult<ClassDto>>(
    loaded ? `/classes?${list.query}` : null,
  );
  const [editing, setEditing] = useState<ClassDto | 'new' | null>(null);
  const year = years.find((y) => y.id === yearId);
  const closed = year?.status === 'closed';

  return (
    <Card
      title="Classes"
      description="Groupes d’étudiants d’une année : ils servent aux inscriptions, emplois du temps et affectations."
      className="space-y-4"
    >
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher une classe…"
        includeArchived={list.includeArchived}
        onIncludeArchived={list.setIncludeArchived}
        actions={
          canManage && (
            <Button
              icon={<Plus className="size-4" />}
              onClick={() => setEditing('new')}
              disabled={!yearId || closed || programs.length === 0}
              title={
                closed
                  ? 'Année clôturée : lecture seule'
                  : programs.length === 0
                    ? 'Créez d’abord une formation'
                    : undefined
              }
            >
              Nouvelle classe
            </Button>
          )
        }
      >
        <div className="w-44">
          <SelectField
            label="Année"
            value={yearId}
            onChange={(e) => {
              setYearId(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Toutes</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
                {y.status === 'closed' ? ' (clôturée)' : ''}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="w-64">
          <SelectField
            label="Formation"
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value);
              list.setPage(1);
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
      </ListToolbar>

      {(loading || !loaded) && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState title="Aucune classe" icon={<Users className="size-5" />}>
          Aucune classe pour ces critères.
        </EmptyState>
      ) : (
        <>
          <Table>
            <THead>
              <Tr>
                <Th>Classe</Th>
                <Th>Formation</Th>
                <Th>Niveau</Th>
                <Th>Spécialité</Th>
                <Th>Campus</Th>
                <Th>Année</Th>
                <Th align="right">Capacité</Th>
                {canManage && <Th />}
              </Tr>
            </THead>
            <tbody>
              {data.data.map((c) => (
                <Tr key={c.id} muted={c.archivedAt !== null}>
                  <Td>
                    <span className="font-medium text-navy">{c.name}</span>
                    <span className="ml-2 text-xs text-muted">{c.code}</span>{' '}
                    {c.archivedAt && <Badge>Archivée</Badge>}
                  </Td>
                  <Td>{c.programName}</Td>
                  <Td>{c.levelName}</Td>
                  <Td>{c.specializationName ?? '—'}</Td>
                  <Td>{c.campusName ?? '—'}</Td>
                  <Td>{c.academicYearName}</Td>
                  <Td align="right">{c.capacity ?? '—'}</Td>
                  {canManage && (
                    <Td>
                      <RowActions
                        basePath="/classes"
                        id={c.id}
                        label={c.name}
                        archived={c.archivedAt !== null}
                        onEdit={() => setEditing(c)}
                        onDone={reload}
                        canDelete={false}
                      />
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={data.meta} onPage={list.setPage} unit="classe(s)" />
        </>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvelle classe' : 'Modifier la classe'}
        wide
      >
        {editing !== null && (
          <ClassForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? null : editing}
            academicYearId={yearId}
            programs={programs}
            onDone={(saved) => {
              setEditing(null);
              if (saved) reload();
            }}
          />
        )}
      </Dialog>
    </Card>
  );
}

function ClassForm({
  initial,
  academicYearId,
  programs,
  onDone,
}: {
  initial: ClassDto | null;
  academicYearId: string;
  programs: ReturnType<typeof programOptions>;
  onDone: (saved: boolean) => void;
}) {
  const campuses = useCampusOptions();
  const [programId, setProgramId] = useState(initial?.programId ?? programs[0]?.id ?? '');
  const program = useApi<ProgramDetail>(programId ? `/programs/${programId}` : null);
  const levels = program.data?.levels ?? [];
  const specializations = (program.data?.specializations ?? []).filter((s) => !s.archivedAt);

  return (
    <EntityForm
      initial={{
        levelId: initial?.levelId ?? '',
        specializationId: initial?.specializationId ?? '',
        campusId: initial?.campusId ?? '',
        code: initial?.code ?? '',
        name: initial?.name ?? '',
        capacity: (initial?.capacity ?? '') as string | number,
      }}
      path={initial ? `/classes/${initial.id}` : '/classes'}
      method={initial ? 'PATCH' : 'POST'}
      transform={(f) => ({
        ...(initial ? {} : { academicYearId }),
        programId,
        levelId: f.levelId || levels[0]?.id,
        specializationId: f.specializationId || null,
        campusId: f.campusId || null,
        code: f.code,
        name: f.name,
        capacity: f.capacity === '' ? null : Number(f.capacity),
      })}
      onCancel={() => onDone(false)}
      onSaved={() => onDone(true)}
      render={(form, set, error) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Formation *"
            value={programId}
            onChange={(e) => setProgramId(e.target.value)}
            error={fieldError(error, 'programId')}
          >
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Niveau *"
            value={form.levelId || levels[0]?.id || ''}
            onChange={(e) => set('levelId', e.target.value)}
            error={fieldError(error, 'levelId')}
            hint={levels.length === 0 ? 'Cette formation n’a pas encore de niveau.' : undefined}
          >
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Spécialité"
            value={form.specializationId}
            onChange={(e) => set('specializationId', e.target.value)}
            error={fieldError(error, 'specializationId')}
          >
            <option value="">Aucune</option>
            {specializations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Campus"
            value={form.campusId}
            onChange={(e) => set('campusId', e.target.value)}
            error={fieldError(error, 'campusId')}
          >
            <option value="">Non précisé</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <Field
            label="Code *"
            value={form.code}
            onChange={(e) => set('code', e.target.value)}
            error={fieldError(error, 'code')}
            hint="Ex. SI-L1-A"
          />
          <Field
            label="Nom *"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            error={fieldError(error, 'name')}
          />
          <Field
            label="Capacité (places)"
            type="number"
            min={1}
            value={String(form.capacity)}
            onChange={(e) => set('capacity', e.target.value)}
            error={fieldError(error, 'capacity')}
          />
        </div>
      )}
    />
  );
}

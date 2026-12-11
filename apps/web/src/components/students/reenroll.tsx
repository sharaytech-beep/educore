'use client';

import type { PaginatedResult, StudentListItem } from '@educore/validation';
import { Repeat } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import {
  PlacementFields,
  StudentStatusBadge,
  emptyPlacement,
  fullName,
  useClasses,
  useYearOptions,
  type PlacementValue,
} from './shared';

/**
 * Réinscription en masse : les étudiants d'une classe de l'année passée sont inscrits, en une fois, dans une classe
 * de l'année suivante (tout ou rien). Les passages issus des délibérations arriveront avec le module 13.
 */
export function BulkReenroll() {
  const toast = useToast();
  const { years } = useYearOptions();
  const [sourceYear, setSourceYear] = useState('');
  const [sourceClass, setSourceClass] = useState('');
  const sourceClasses = useClasses(sourceYear);
  const [target, setTarget] = useState<PlacementValue>(emptyPlacement);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useApi<PaginatedResult<StudentListItem>>(
    sourceYear && sourceClass
      ? `/students?academicYearId=${sourceYear}&classId=${sourceClass}&status=active&pageSize=100&sort=lastName`
      : null,
  );
  const students = useMemo(() => list.data?.data ?? [], [list.data]);
  const chosen = students.filter((s) => !excluded.has(s.id));
  const ready =
    chosen.length > 0 &&
    Object.values(target).every(Boolean) &&
    target.academicYearId !== sourceYear;

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<{ enrolled: number }>('/enrollments/bulk-reenroll', {
      body: {
        academicYearId: target.academicYearId,
        items: chosen.map((s) => ({
          studentId: s.id,
          programId: target.programId,
          levelId: target.levelId,
          classId: target.classId,
        })),
      },
    });
    setBusy(false);
    setConfirm(false);
    if (!result.ok) return setError(result.error.message);
    toast.success(`${result.data.enrolled} étudiant(s) réinscrit(s).`);
    setExcluded(new Set());
    list.reload();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
      <div className="space-y-6">
        <Card title="1. Classe d’origine">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Année"
              value={sourceYear}
              onChange={(e) => {
                setSourceYear(e.target.value);
                setSourceClass('');
              }}
            >
              <option value="">Choisir…</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Classe"
              value={sourceClass}
              disabled={!sourceYear}
              onChange={(e) => setSourceClass(e.target.value)}
            >
              <option value="">Choisir…</option>
              {sourceClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectField>
          </div>
        </Card>
        <Card title="2. Inscription de destination">
          <PlacementFields value={target} onChange={setTarget} />
          {target.academicYearId && target.academicYearId === sourceYear && (
            <Alert tone="warning" className="mt-4">
              Choisissez une autre année que celle d’origine.
            </Alert>
          )}
        </Card>
      </div>
      <Card
        title="3. Étudiants à réinscrire"
        description={
          students.length > 0 ? `${chosen.length} sur ${students.length} sélectionné(s)` : undefined
        }
        actions={
          <Button
            icon={<Repeat className="size-4" />}
            disabled={!ready}
            onClick={() => setConfirm(true)}
          >
            Réinscrire
          </Button>
        }
      >
        {error && (
          <Alert tone="error" className="mb-4">
            {error}
          </Alert>
        )}
        {!sourceClass ? (
          <EmptyState title="Choisissez la classe d’origine">
            Ses étudiants actifs s’afficheront ici.
          </EmptyState>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : students.length === 0 ? (
          <EmptyState title="Aucun étudiant actif dans cette classe" />
        ) : (
          <Table>
            <THead>
              <tr>
                <Th className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Tout sélectionner"
                    checked={excluded.size === 0}
                    onChange={() =>
                      setExcluded(
                        excluded.size === 0 ? new Set(students.map((s) => s.id)) : new Set(),
                      )
                    }
                    className="size-4 accent-[var(--color-primary)]"
                  />
                </Th>
                <Th>Matricule</Th>
                <Th>Étudiant</Th>
                <Th>Statut</Th>
              </tr>
            </THead>
            <tbody>
              {students.map((s) => (
                <Tr key={s.id}>
                  <Td>
                    <input
                      type="checkbox"
                      aria-label={`Sélectionner ${fullName(s)}`}
                      checked={!excluded.has(s.id)}
                      onChange={() => {
                        const next = new Set(excluded);
                        if (next.has(s.id)) next.delete(s.id);
                        else next.add(s.id);
                        setExcluded(next);
                      }}
                      className="size-4 accent-[var(--color-primary)]"
                    />
                  </Td>
                  <Td className="tabular-nums">{s.matricule}</Td>
                  <Td>{fullName(s)}</Td>
                  <Td>
                    <StudentStatusBadge status={s.status} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <ConfirmDialog
        open={confirm}
        title="Confirmer la réinscription"
        message={`${chosen.length} étudiant(s) seront inscrits dans la classe choisie. Si l’un d’eux ne peut pas l’être, rien n’est enregistré.`}
        confirmLabel="Réinscrire"
        loading={busy}
        onConfirm={() => void submit()}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}

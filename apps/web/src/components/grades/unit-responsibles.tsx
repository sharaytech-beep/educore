'use client';

import type { ClassDto, PaginatedResult, UnitResponsibleDto } from '@educore/validation';
import { Layers } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Responsables d'UE par classe (D-52) : le responsable crée et saisit l'examen et le rattrapage de l'UE quand la
 * règle de calcul prévoit une composante d'UE (évaluation sommative, par exemple).
 */
export function UnitResponsibles() {
  const toast = useToast();
  const classes =
    useApi<PaginatedResult<ClassDto>>('/classes?pageSize=100&sort=name').data?.data ?? [];
  const [classId, setClassId] = useState('');
  const { data, error, loading, reload } = useApi<UnitResponsibleDto[]>(
    classId ? `/unit-responsibles?classId=${classId}` : null,
  );
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<ApiError | null>(null);

  async function assign(unitId: string, teacherId: string) {
    setSaving(unitId);
    setSaveError(null);
    const result = await apiFetch('/unit-responsibles', {
      method: 'PUT',
      body: { classId, teachingUnitId: unitId, teacherId: teacherId || null },
    });
    setSaving(null);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    toast.success(teacherId ? 'Responsable désigné.' : 'Responsable retiré.');
    reload();
  }

  return (
    <div className="space-y-4">
      <div className="w-full sm:w-72">
        <SelectField label="Classe" value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">Choisir une classe…</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      </div>
      {!classId ? (
        <EmptyState icon={<Layers className="size-5" />} title="Choisissez une classe">
          Le responsable d’une UE crée et saisit l’examen de l’UE (et son rattrapage) quand la règle
          de calcul de la formation prévoit une note d’UE.
        </EmptyState>
      ) : loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucune UE">La maquette de cette classe n’a pas encore d’UE.</EmptyState>
      ) : (
        <Card>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-3 font-medium">Période</th>
                  <th className="px-2 py-2 font-medium">UE</th>
                  <th className="px-2 py-2 text-right font-medium">Crédits</th>
                  <th className="py-2 pl-3 font-medium">Responsable</th>
                </tr>
              </thead>
              <tbody>
                {data.map((u) => (
                  <tr key={u.teachingUnitId} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3 text-muted">{u.periodLabel}</td>
                    <td className="px-2 py-2">
                      <span className="font-medium text-navy">{u.unitCode}</span> — {u.unitName}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{u.credits}</td>
                    <td className="w-72 py-2 pl-3">
                      <SelectField
                        label={`Responsable de ${u.unitCode}`}
                        value={u.teacherId ?? ''}
                        disabled={saving === u.teachingUnitId}
                        onChange={(e) => void assign(u.teachingUnitId, e.target.value)}
                      >
                        <option value="">— Aucun —</option>
                        {u.candidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </SelectField>
                      {u.candidates.length === 0 && (
                        <p className="mt-1 text-xs text-muted">
                          Aucun enseignant affecté à une matière de l’UE.
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {saveError && <Alert tone="error">{saveError.message}</Alert>}
    </div>
  );
}

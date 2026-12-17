'use client';

import type {
  AttendanceSettingsDto,
  PaginatedResult,
  ProgramDto,
  ThresholdDto,
} from '@educore/validation';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Règles de présence : délai de verrouillage de l'appel, tolérance du QR, seuils d'alerte par formation. */
export function AttendanceRules() {
  return (
    <div className="space-y-6">
      <SettingsCard />
      <ThresholdsCard />
    </div>
  );
}

function SettingsCard() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<AttendanceSettingsDto>('/attendance/settings');
  const [form, setForm] = useState({ lockDelayHours: '', qrLateAfterMinutes: '' });
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) {
      setForm({
        lockDelayHours: String(data.lockDelayHours),
        qrLateAfterMinutes: String(data.qrLateAfterMinutes),
      });
    }
  }, [data]);

  async function save() {
    setBusy(true);
    setSaveError(null);
    const result = await apiFetch('/attendance/settings', { method: 'PUT', body: form });
    setBusy(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    toast.success('Règles de présence enregistrées.');
  }

  return (
    <Card
      title="Verrouillage et pointage"
      description="Après le délai, l’appel ne se modifie plus que par une correction motivée et tracée. Le délai s’applique aux appels ouverts ensuite."
    >
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Délai de verrouillage (heures après la fin de la séance) *"
              type="number"
              min={0}
              max={720}
              value={form.lockDelayHours}
              onChange={(e) => setForm((f) => ({ ...f, lockDelayHours: e.target.value }))}
              error={fieldError(saveError, 'lockDelayHours')}
            />
            <Field
              label="Tolérance du QR avant retard (minutes après le début) *"
              type="number"
              min={0}
              max={240}
              value={form.qrLateAfterMinutes}
              onChange={(e) => setForm((f) => ({ ...f, qrLateAfterMinutes: e.target.value }))}
              error={fieldError(saveError, 'qrLateAfterMinutes')}
            />
          </div>
          {saveError && !saveError.details && <Alert tone="error">{saveError.message}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" loading={busy}>
              Enregistrer
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function ThresholdsCard() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<ThresholdDto[]>('/attendance/thresholds');
  const [editing, setEditing] = useState<ThresholdDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<ThresholdDto | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const result = await apiFetch(`/attendance/thresholds/${removing.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success('Seuils supprimés.');
    setRemoving(null);
    reload();
  }

  const value = (n: number | null, unit = '') => (n == null ? '—' : `${n}${unit}`);

  return (
    <Card
      title="Seuils d’alerte"
      description="Sur l’année académique : absences non justifiées, taux d’absence (à partir de 5 séances appelées) et retards. Un seuil franchi déclenche une alerte unique (notifications au module 16)."
      actions={
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" />
          Ajouter des seuils
        </Button>
      }
    >
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucun seuil">
          Définissez des seuils par défaut, puis, au besoin, des seuils propres à une formation.
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Formation</th>
                <th className="px-4 py-2 text-right font-medium">Absences</th>
                <th className="px-4 py-2 text-right font-medium">Taux</th>
                <th className="px-4 py-2 text-right font-medium">Retards</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2 font-medium text-navy">
                    {t.programName ?? 'Par défaut (toutes formations)'}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{value(t.maxAbsences)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {value(t.maxAbsenceRate, ' %')}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{value(t.maxLates)}</td>
                  <td className="px-4 py-2 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Modifier"
                      onClick={() => setEditing(t)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Supprimer"
                      onClick={() => setRemoving(t)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <ThresholdDialog
          threshold={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.success('Seuils enregistrés.');
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        title="Supprimer ces seuils"
        message={`Les alertes déjà émises restent dans les dossiers. ${removing?.programName ?? 'Les seuils par défaut'} ne s’appliqueront plus.`}
        confirmLabel="Supprimer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}

function ThresholdDialog({
  threshold,
  onClose,
  onSaved,
}: {
  threshold: ThresholdDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const programs =
    useApi<PaginatedResult<ProgramDto>>(threshold ? null : '/programs?pageSize=100&sort=name').data
      ?.data ?? [];
  const [form, setForm] = useState({
    programId: threshold?.programId ?? '',
    maxAbsences: threshold?.maxAbsences != null ? String(threshold.maxAbsences) : '',
    maxAbsenceRate: threshold?.maxAbsenceRate != null ? String(threshold.maxAbsenceRate) : '',
    maxLates: threshold?.maxLates != null ? String(threshold.maxLates) : '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    setBusy(true);
    setError(null);
    const body = { ...form, programId: form.programId || null };
    const result = threshold
      ? await apiFetch(`/attendance/thresholds/${threshold.id}`, { method: 'PATCH', body })
      : await apiFetch('/attendance/thresholds', { body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={threshold ? 'Modifier les seuils' : 'Ajouter des seuils'}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {threshold ? (
          <p className="text-sm font-medium text-navy">
            {threshold.programName ?? 'Seuils par défaut (toutes formations)'}
          </p>
        ) : (
          <SelectField
            label="Formation"
            value={form.programId}
            onChange={(e) => set('programId')(e.target.value)}
            error={fieldError(error, 'programId')}
          >
            <option value="">Par défaut (toutes formations)</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Absences non justifiées"
            type="number"
            min={1}
            value={form.maxAbsences}
            onChange={(e) => set('maxAbsences')(e.target.value)}
            error={fieldError(error, 'maxAbsences')}
          />
          <Field
            label="Taux d’absence (%)"
            type="number"
            min={1}
            max={100}
            value={form.maxAbsenceRate}
            onChange={(e) => set('maxAbsenceRate')(e.target.value)}
            error={fieldError(error, 'maxAbsenceRate')}
          />
          <Field
            label="Retards"
            type="number"
            min={1}
            value={form.maxLates}
            onChange={(e) => set('maxLates')(e.target.value)}
            error={fieldError(error, 'maxLates')}
          />
        </div>
        <p className="text-xs text-muted">
          Laissez vide un seuil inutile ; au moins un est demandé.
        </p>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

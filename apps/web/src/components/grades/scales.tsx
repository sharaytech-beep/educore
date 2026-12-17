'use client';

import type { GradeScaleDto } from '@educore/validation';
import { Archive, Plus, Ruler, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/** Barèmes de l'établissement : /10, /20, /100, %, ou par niveaux (A, B, C… avec leur valeur pour les moyennes). */
export function ScalesManager() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<GradeScaleDto[]>(
    '/grade-scales?includeArchived=true',
  );
  const [creating, setCreating] = useState(false);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;

  async function archive(s: GradeScaleDto) {
    const result = await apiFetch(`/grade-scales/${s.id}`, {
      method: 'PATCH',
      body: { archived: !s.archivedAt },
    });
    if (!result.ok) toast.error(result.error.message);
    else {
      toast.success(s.archivedAt ? 'Barème restauré.' : 'Barème archivé.');
      reload();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" />
          Nouveau barème
        </Button>
      </div>
      {!data || data.length === 0 ? (
        <EmptyState icon={<Ruler className="size-5" />} title="Aucun barème">
          Créez au moins le barème sur 20 : chaque évaluation en choisit un.
        </EmptyState>
      ) : (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-line">
            {data.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-navy">
                    {s.name} <span className="text-muted">({s.label})</span>
                  </p>
                  {s.levels && (
                    <p className="text-xs text-muted">
                      {s.levels
                        .map(
                          (l) =>
                            `${l.code} ${l.label} = ${l.ratio === null ? 'non compté' : `${Math.round(l.ratio * 100)} %`}`,
                        )
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {s.inUse && <Badge tone="info">Utilisé</Badge>}
                  {s.archivedAt && <Badge tone="neutral">Archivé</Badge>}
                  <Button size="sm" variant="ghost" onClick={() => void archive(s)}>
                    <Archive className="size-4" />
                    {s.archivedAt ? 'Restaurer' : 'Archiver'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {creating && (
        <ScaleDialog
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            toast.success('Barème créé.');
            reload();
          }}
        />
      )}
    </div>
  );
}

type LevelRow = { code: string; label: string; percent: string; counted: boolean };

function ScaleDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<'numeric' | 'percent' | 'levels'>('numeric');
  const [name, setName] = useState('');
  const [max, setMax] = useState('20');
  const [levels, setLevels] = useState<LevelRow[]>([
    { code: 'A', label: 'Très bien', percent: '100', counted: true },
    { code: 'B', label: 'Bien', percent: '75', counted: true },
    { code: 'C', label: 'Passable', percent: '50', counted: true },
    { code: 'D', label: 'Insuffisant', percent: '25', counted: true },
  ]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const setLevel = (i: number, patch: Partial<LevelRow>) =>
    setLevels((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit() {
    setBusy(true);
    setError(null);
    const body =
      kind === 'levels'
        ? {
            name,
            kind: 'levels',
            levels: levels.map((l) => ({
              code: l.code,
              label: l.label,
              ratio: l.counted ? Number(l.percent.replace(',', '.')) / 100 : null,
            })),
          }
        : {
            name,
            kind: 'numeric',
            max: kind === 'percent' ? '100' : max,
            isPercent: kind === 'percent',
          };
    const result = await apiFetch('/grade-scales', { body });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title="Nouveau barème">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nom *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
          />
          <SelectField
            label="Type *"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
          >
            <option value="numeric">Note sur un maximum</option>
            <option value="percent">Pourcentage</option>
            <option value="levels">Niveaux (A, B, C…, acquis…)</option>
          </SelectField>
          {kind === 'numeric' && (
            <Field
              label="Note maximale *"
              inputMode="decimal"
              value={max}
              onChange={(e) => setMax(e.target.value)}
              error={fieldError(error, 'max')}
            />
          )}
        </div>
        {kind === 'levels' && (
          <div className="space-y-2">
            <p className="text-sm text-muted">
              Valeur d’un niveau dans les moyennes, en pourcentage de la note maximale (ou non
              compté).
            </p>
            {levels.map((l, i) => (
              <div
                key={i}
                className="grid grid-cols-[5rem_1fr] items-end gap-2 border-b border-line pb-3 last:border-0 sm:grid-cols-[5rem_1fr_6rem_auto_auto] sm:border-0 sm:pb-0"
              >
                <Field
                  label="Code"
                  value={l.code}
                  onChange={(e) => setLevel(i, { code: e.target.value })}
                />
                <Field
                  label="Libellé"
                  value={l.label}
                  onChange={(e) => setLevel(i, { label: e.target.value })}
                />
                <Field
                  label="Valeur %"
                  inputMode="decimal"
                  value={l.percent}
                  disabled={!l.counted}
                  onChange={(e) => setLevel(i, { percent: e.target.value })}
                />
                <CheckboxField
                  label="Compté"
                  checked={l.counted}
                  onChange={(v) => setLevel(i, { counted: v })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Retirer le niveau ${l.code}`}
                  onClick={() => setLevels((ls) => ls.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setLevels((ls) => [...ls, { code: '', label: '', percent: '0', counted: true }])
              }
            >
              <Plus className="size-4" />
              Ajouter un niveau
            </Button>
            {fieldError(error, 'levels') && (
              <p className="text-sm text-danger">{fieldError(error, 'levels')}</p>
            )}
          </div>
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        {error?.details &&
          !fieldError(error, 'name') &&
          !fieldError(error, 'levels') &&
          !fieldError(error, 'max') && (
            <Alert tone="error">
              Vérifiez les niveaux (code et libellé obligatoires, valeur entre 0 et 100).
            </Alert>
          )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Créer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

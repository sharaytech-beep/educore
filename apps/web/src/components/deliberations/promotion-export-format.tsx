'use client';

import {
  DEFAULT_PROMOTION_EXPORT,
  PROMOTION_EXPORT_VARIABLES,
  PROMOTION_ORDERS,
  PROMOTION_ORDER_LABELS,
  PROMOTION_PERSON_LABELS,
  PROMOTION_RESULT_LABELS,
  PROMOTION_UNIT_LABELS,
  type PromotionExportFormat,
} from '@educore/validation';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

type Column<V extends string> = { header: string; value: V };

/** Liste de colonnes : en-tête (motif) et valeur, dans l'ordre du classeur. */
function Columns<V extends string>({
  title,
  hint,
  columns,
  labels,
  disabled,
  onChange,
}: {
  title: string;
  hint?: string;
  columns: Column<V>[];
  labels: Record<V, string>;
  disabled: boolean;
  onChange: (next: Column<V>[]) => void;
}) {
  const values = Object.keys(labels) as V[];
  const move = (i: number, d: number) => {
    const next = [...columns];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x!);
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium text-navy">{title}</p>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      <div className="space-y-1.5">
        {columns.map((c, i) => (
          <div
            key={i}
            className="flex flex-wrap items-center gap-2 max-sm:border-b max-sm:border-line max-sm:pb-3"
          >
            <input
              aria-label={`En-tête ${i + 1}`}
              className="h-9 w-full rounded-lg sm:w-48 border border-line px-2 text-sm"
              value={c.header}
              disabled={disabled}
              onChange={(e) =>
                onChange(columns.map((x, j) => (j === i ? { ...x, header: e.target.value } : x)))
              }
            />
            <select
              aria-label={`Valeur ${i + 1}`}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line px-2 text-sm"
              value={c.value}
              disabled={disabled}
              onChange={(e) =>
                onChange(
                  columns.map((x, j) => (j === i ? { ...x, value: e.target.value as V } : x)),
                )
              }
            >
              {values.map((v) => (
                <option key={v} value={v}>
                  {labels[v]}
                </option>
              ))}
            </select>
            {!disabled && (
              <>
                <Button
                  variant="subtle"
                  aria-label="Monter"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  variant="subtle"
                  aria-label="Descendre"
                  disabled={i === columns.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  variant="subtle"
                  aria-label="Retirer"
                  onClick={() => onChange(columns.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </>
            )}
          </div>
        ))}
      </div>
      {!disabled && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange([...columns, { header: '', value: values[0]! }])}
        >
          <Plus className="size-4" />
          Ajouter une colonne
        </Button>
      )}
    </div>
  );
}

/**
 * Format de l'export Excel des promotions (bouton « Classeur de la promotion » d'une délibération annuelle) :
 * onglets, en-têtes et titres de fichier de l'établissement.
 */
export function PromotionExportSettings() {
  const toast = useToast();
  const canManage = useCan('deliberations.deliberation.manage');
  const { data, error, loading, reload } = useApi<PromotionExportFormat>(
    '/deliberation-settings/promotion-export',
  );
  const [form, setForm] = useState<PromotionExportFormat | null>(null);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!form) return null;
  const disabled = !canManage;
  const semesters = (patch: Partial<PromotionExportFormat['semesters']>) =>
    setForm({ ...form, semesters: { ...form.semesters, ...patch } });
  const cursus = (
    kind: 'attestation' | 'diploma',
    patch: Partial<PromotionExportFormat['attestation']>,
  ) => setForm({ ...form, [kind]: { ...form[kind], ...patch } });

  async function save() {
    if (!form) return;
    setBusy(true);
    setSaveError(null);
    const result = await apiFetch<PromotionExportFormat>(
      '/deliberation-settings/promotion-export',
      { method: 'PUT', body: form },
    );
    setBusy(false);
    if (!result.ok) return setSaveError(result.error);
    toast.success('Format de l’export enregistré.');
    reload();
  }

  return (
    <Card className="space-y-6">
      <div>
        <h3 className="font-semibold text-navy">Export Excel des promotions</h3>
        <p className="text-sm text-muted">
          Disposition du classeur produit par « Classeur de la promotion » (délibération annuelle
          validée) : un onglet par semestre, puis les attestations et les diplômes au dernier
          niveau. Réglez les noms d’onglets, les en-têtes et les titres pour retrouver exactement
          votre fichier.
        </p>
        <p className="mt-2 text-xs text-muted">
          Variables des titres et des lignes :{' '}
          {PROMOTION_EXPORT_VARIABLES.map((v) => (
            <span key={v.name} className="mr-2 inline-block">
              <code className="text-navy">{`{${v.name}}`}</code> {v.label}
            </span>
          ))}
        </p>
      </div>

      <section className="space-y-4">
        <h4 className="text-sm font-semibold uppercase text-muted">Onglets de semestre</h4>
        <div className="grid gap-4 md:grid-cols-3">
          <Field
            label="Nom de l’onglet"
            value={form.semesters.sheet}
            disabled={disabled}
            onChange={(e) => semesters({ sheet: e.target.value })}
            hint="{semester} : semestre du cursus."
          />
          <Field
            label="Note absente"
            value={form.absentText}
            disabled={disabled}
            onChange={(e) => setForm({ ...form, absentText: e.target.value })}
          />
          <SelectField
            label="Ordre des étudiants"
            value={form.order}
            disabled={disabled}
            onChange={(e) =>
              setForm({ ...form, order: e.target.value as PromotionExportFormat['order'] })
            }
          >
            {PROMOTION_ORDERS.map((o) => (
              <option key={o} value={o}>
                {PROMOTION_ORDER_LABELS[o]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Mention sous le premier seuil"
            value={form.belowMention}
            disabled={disabled}
            onChange={(e) => setForm({ ...form, belowMention: e.target.value })}
            hint="Moyennes de semestre et d’année, ex. Insuffisant."
          />
        </div>
        <Field
          label="Titre du fichier"
          value={form.semesters.title}
          disabled={disabled}
          onChange={(e) => semesters({ title: e.target.value })}
        />
        <Field
          label="Ligne d’identité"
          value={form.semesters.identityLine}
          disabled={disabled}
          onChange={(e) => semesters({ identityLine: e.target.value })}
        />
        <Columns
          title="Colonnes d’identité (début de ligne)"
          columns={form.semesters.identity}
          labels={PROMOTION_PERSON_LABELS}
          disabled={disabled}
          onChange={(identity) => semesters({ identity })}
        />
        <Columns
          title="Colonnes de chaque UE"
          hint="Après les notes des EC (en-tête = code de l’EC). {ue} : code de l’UE."
          columns={form.semesters.unit}
          labels={PROMOTION_UNIT_LABELS}
          disabled={disabled}
          onChange={(unit) => semesters({ unit })}
        />
        <Columns
          title="Résultats du semestre (fin de ligne)"
          hint="{semester} : semestre du cursus."
          columns={form.semesters.semester}
          labels={PROMOTION_RESULT_LABELS}
          disabled={disabled}
          onChange={(semester) => semesters({ semester })}
        />
        <Columns
          title="Résultats de l’année (dernier semestre de chaque année)"
          hint="{year} : année du cursus."
          columns={form.semesters.year}
          labels={PROMOTION_RESULT_LABELS}
          disabled={disabled}
          onChange={(year) => semesters({ year })}
        />
        <div className="space-y-2">
          <p className="text-sm font-medium text-navy">Décisions de l’année</p>
          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                ['admitted', 'Admis'],
                ['finalAdmitted', 'Admis au dernier niveau'],
                ['conditional', 'Passage conditionnel'],
                ['repeat', 'Redoublement'],
                ['adjourned', 'Ajourné'],
                ['retake', 'Rattrapage'],
              ] as const
            ).map(([key, label]) => (
              <Field
                key={key}
                label={label}
                value={form.yearDecisions[key]}
                disabled={disabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    yearDecisions: { ...form.yearDecisions, [key]: e.target.value },
                  })
                }
              />
            ))}
          </div>
        </div>
      </section>

      {(['attestation', 'diploma'] as const).map((kind) => {
        const conf = form[kind];
        return (
          <section key={kind} className="space-y-4">
            <h4 className="text-sm font-semibold uppercase text-muted">
              {kind === 'attestation' ? 'Onglet des attestations' : 'Onglet des diplômes'}
            </h4>
            <CheckboxField
              label="Inclure cet onglet (classe du dernier niveau)"
              checked={conf.enabled}
              disabled={disabled}
              onChange={(enabled) => cursus(kind, { enabled })}
            />
            {conf.enabled && (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  <Field
                    label="Nom de l’onglet"
                    value={conf.sheet}
                    disabled={disabled}
                    onChange={(e) => cursus(kind, { sheet: e.target.value })}
                  />
                </div>
                <Field
                  label="Titre du fichier"
                  value={conf.title}
                  disabled={disabled}
                  onChange={(e) => cursus(kind, { title: e.target.value })}
                />
                <Field
                  label="Ligne d’identité"
                  value={conf.identityLine}
                  disabled={disabled}
                  onChange={(e) => cursus(kind, { identityLine: e.target.value })}
                />
                <Field
                  label="Décision du cursus"
                  value={conf.decision}
                  disabled={disabled}
                  onChange={(e) => cursus(kind, { decision: e.target.value })}
                />
                <Columns
                  title="Colonnes"
                  hint="Une ligne par admis, dans l’ordre de la moyenne de cursus ; numéro du document émis."
                  columns={conf.columns}
                  labels={PROMOTION_PERSON_LABELS}
                  disabled={disabled}
                  onChange={(columns) => cursus(kind, { columns })}
                />
              </>
            )}
          </section>
        );
      })}

      {saveError && <Alert tone="error">{saveError.message}</Alert>}
      {canManage && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => setForm(DEFAULT_PROMOTION_EXPORT)}>
            <RotateCcw className="size-4" />
            Format proposé
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Enregistrer le format
          </Button>
        </div>
      )}
    </Card>
  );
}

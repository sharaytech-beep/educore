'use client';

import type { GradingConfig, GradingPeriod, GradingResult, MarkValue } from '@educore/shared';
import {
  GRADING_SCOPE_LABELS,
  GRADING_SCOPES,
  PERIOD_STATUS_LABELS,
  SUBJECT_STATUS_LABELS,
  UNIT_STATUS_LABELS,
  YEAR_DECISION_LABELS,
  type CurriculumDetail,
  type CurriculumSummary,
  type GradingPresetDto,
  type GradingRuleDetail,
  type GradingRuleDto,
  type GradingScope,
  type PaginatedResult,
  type ResolvedGradingRule,
} from '@educore/validation';
import { Calculator, History, Pencil, Plus, Scale } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { frNumber, programOptions, useAcademicTree, useYearOptions } from './shared';

const ROUNDING_LABELS: Record<GradingConfig['scale']['rounding'], string> = {
  half_up: 'Au plus proche (0,005 → 0,01)',
  truncate: 'Troncature',
  none: 'Aucun arrondi',
};
const MISSING_LABELS: Record<GradingConfig['missingAssessment'], string> = {
  zero: 'Comptée 0',
  ignore: 'Ignorée (les autres composantes sont repondérées)',
  incomplete: 'Matière incomplète',
};
const RETAKE_LABELS: Record<GradingConfig['retake']['policy'], string> = {
  best: 'Meilleure des deux notes',
  replace: 'La note de rattrapage remplace',
  capped: 'Note de rattrapage plafonnée',
  replace_capped: 'La note de rattrapage remplace, plafonnée',
};
const hasCap = (policy: GradingConfig['retake']['policy']) =>
  policy === 'capped' || policy === 'replace_capped';
const BASIS_LABELS = { coefficient: 'Coefficients', credits: 'Crédits' } as const;

function scopeTarget(r: GradingRuleDto): string {
  if (r.scope === 'degree') return `Diplôme : ${r.degreeName ?? '—'}`;
  if (r.scope === 'program') return `Formation : ${r.programName ?? '—'}`;
  return 'Tout l’établissement';
}

// ─── Page ──────────────────────────────────────────────────────────────────────

export function GradingRules() {
  const canManage = useCan('academics.grading_rule.manage');
  const { data, error, loading, reload } = useApi<GradingRuleDto[]>('/grading-rules');
  const [editing, setEditing] = useState<GradingRuleDto | 'new' | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <Card
        title="Règles en vigueur"
        description="La règle la plus précise s’applique : formation et année, puis formation, diplôme et année, diplôme, établissement et année, établissement. Chaque modification crée une nouvelle version ; les anciennes restent consultables."
        actions={
          canManage && (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
              Nouvelle règle
            </Button>
          )
        }
      >
        {loading && !data ? (
          <Loading />
        ) : error ? (
          <LoadError message={error.message} onRetry={reload} />
        ) : !data || data.length === 0 ? (
          <EmptyState title="Aucune règle de calcul" icon={<Scale className="size-5" />}>
            Créez la règle de l’établissement à partir d’un modèle (LMD ou classique), puis
            ajustez-la au règlement des études.
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Règle</Th>
                <Th>Portée</Th>
                <Th>Année</Th>
                <Th>Système</Th>
                <Th>Barème</Th>
                <Th>Version</Th>
                <Th />
              </Tr>
            </THead>
            <tbody>
              {data.map((r) => (
                <Tr key={r.id}>
                  <Td>
                    <button
                      type="button"
                      className="font-medium text-navy hover:text-primary"
                      onClick={() => setViewing(r.id)}
                    >
                      {r.name}
                    </button>
                  </Td>
                  <Td>{scopeTarget(r)}</Td>
                  <Td>{r.academicYearName ?? 'Toutes'}</Td>
                  <Td>{r.config.system === 'lmd' ? 'LMD' : 'Classique'}</Td>
                  <Td>/{r.config.scale.max}</Td>
                  <Td>
                    <Badge tone="info">v{r.version}</Badge>
                  </Td>
                  <Td align="right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<History className="size-4" />}
                        onClick={() => setViewing(r.id)}
                      >
                        Détail
                      </Button>
                      {canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Pencil className="size-4" />}
                          onClick={() => setEditing(r)}
                        >
                          Modifier
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <ResolveCard />
      <Simulator rules={data ?? []} />

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing === 'new'
            ? 'Nouvelle règle de calcul'
            : `Nouvelle version de « ${editing?.name ?? ''} »`
        }
        wide
      >
        {editing !== null && (
          <RuleForm
            key={editing === 'new' ? 'new' : editing.id}
            rule={editing === 'new' ? null : editing}
            onDone={(saved) => {
              setEditing(null);
              if (saved) reload();
            }}
          />
        )}
      </Dialog>

      <Dialog open={viewing !== null} onClose={() => setViewing(null)} title="Règle de calcul" wide>
        {viewing && (
          <RuleDetail
            id={viewing}
            canManage={canManage}
            onEdit={(r) => {
              setViewing(null);
              setEditing(r);
            }}
            onRetired={() => {
              setViewing(null);
              reload();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

// ─── Détail et historique ──────────────────────────────────────────────────────

function RuleDetail({
  id,
  canManage,
  onEdit,
  onRetired,
}: {
  id: string;
  canManage: boolean;
  onEdit: (r: GradingRuleDto) => void;
  onRetired: () => void;
}) {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<GradingRuleDetail>(`/grading-rules/${id}`);
  const [retiring, setRetiring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retireError, setRetireError] = useState<ApiError | null>(null);

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const current = data.supersededAt === null;

  async function retire() {
    setBusy(true);
    const result = await apiFetch(`/grading-rules/${id}/retire`, { method: 'POST' });
    setBusy(false);
    if (!result.ok) {
      setRetireError(result.error);
      return;
    }
    toast.success('Règle retirée : la règle plus générale s’applique désormais.');
    onRetired();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-base font-semibold text-navy">{data.name}</span>
        <Badge tone="info">v{data.version}</Badge>
        {current ? <Badge tone="success">En vigueur</Badge> : <Badge>Remplacée</Badge>}
      </div>
      <p className="text-sm text-muted">
        {scopeTarget(data)} ·{' '}
        {data.academicYearName ? `année ${data.academicYearName}` : 'toutes les années'} · créée le{' '}
        <DateDisplay value={data.createdAt} withTime />
        {data.createdByName ? ` par ${data.createdByName}` : ''}
      </p>
      {data.changeNote && <Alert tone="info">Motif : {data.changeNote}</Alert>}
      <ConfigSummary config={data.config} />
      {data.history.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-navy">Versions précédentes</h3>
          <ul className="space-y-1 text-sm">
            {data.history.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-2 text-muted">
                <Badge>v{h.version}</Badge>
                <span>
                  <DateDisplay value={h.createdAt} withTime />
                  {h.createdByName ? ` · ${h.createdByName}` : ''}
                  {h.changeNote ? ` · ${h.changeNote}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {canManage && current && (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRetiring(true)}>
            Retirer cette règle
          </Button>
          <Button icon={<Pencil className="size-4" />} onClick={() => onEdit(data)}>
            Modifier (nouvelle version)
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={retiring}
        title="Retirer la règle"
        message="La portée n’aura plus de règle propre : la règle plus générale s’appliquera. L’historique est conservé."
        confirmLabel="Retirer"
        danger
        loading={busy}
        error={retireError && <Alert tone="error">{retireError.message}</Alert>}
        onConfirm={() => void retire()}
        onClose={() => {
          setRetiring(false);
          setRetireError(null);
        }}
      />
    </div>
  );
}

function ConfigSummary({ config: c }: { config: GradingConfig }) {
  const lmd = c.system === 'lmd';
  const yes = (b: boolean) => (b ? 'Oui' : 'Non');
  const rows: [string, ReactNode][] = [
    ['Système', lmd ? 'LMD (UE et crédits)' : 'Classique (coefficients)'],
    [
      'Barème',
      `sur ${c.scale.max}, ${c.scale.decimals} décimale(s), ${ROUNDING_LABELS[c.scale.rounding].toLowerCase()}`,
    ],
    ['Composantes', c.assessments.map((a) => `${a.label} (${frNumber(a.weight)})`).join(' · ')],
    ['Composante manquante', MISSING_LABELS[c.missingAssessment]],
    [
      'Matière acquise à',
      `${frNumber(c.subject.passMark)}${c.subject.eliminatoryMark !== null ? ` · note éliminatoire < ${frNumber(c.subject.eliminatoryMark)}` : ''}`,
    ],
    ...(lmd
      ? ([
          [
            'UE validée à',
            `${frNumber(c.unit.passMark)} · pondération : ${BASIS_LABELS[c.unit.average].toLowerCase()} · compensation entre matières : ${yes(c.unit.compensation)}`,
          ],
          [
            'Semestre validé à',
            `${frNumber(c.period.passMark)} · pondération : ${BASIS_LABELS[c.period.average].toLowerCase()} · compensation entre UE : ${yes(c.period.compensation)}${c.period.compensationFloor !== null ? ` (plancher ${frNumber(c.period.compensationFloor)})` : ''}`,
          ],
          [
            'Année',
            `${frNumber(c.year.passMark)} · compensation entre semestres : ${yes(c.year.compensation)}${c.year.periodWeight === 'equal' ? ' · moyenne simple des périodes' : ''}${c.year.conditionalCreditsPercent !== null ? ` · passage avec dettes à ${c.year.conditionalCreditsPercent} % des crédits` : ''}`,
          ],
          ['UE capitalisées', yes(c.capitalizeUnits)],
        ] as [string, ReactNode][])
      : ([
          [
            'Période validée à',
            `${frNumber(c.period.passMark)} · compensation : ${yes(c.period.compensation)}`,
          ],
          [
            'Année validée à',
            `${frNumber(c.year.passMark)} · compensation entre périodes : ${yes(c.year.compensation)}`,
          ],
        ] as [string, ReactNode][])),
    [
      'Rattrapage',
      `${RETAKE_LABELS[c.retake.policy]}${hasCap(c.retake.policy) && c.retake.cap !== null ? ` (${frNumber(c.retake.cap)})` : ''}`,
    ],
  ];
  return (
    <dl className="grid gap-x-6 gap-y-2 rounded-lg bg-surface p-4 text-sm sm:grid-cols-[12rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="text-navy">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ─── Formulaire (création ou nouvelle version) ─────────────────────────────────

function RuleForm({
  rule,
  onDone,
}: {
  rule: GradingRuleDto | null;
  onDone: (saved: boolean) => void;
}) {
  const toast = useToast();
  const presets = useApi<GradingPresetDto[]>('/grading-rules/presets');
  const tree = useAcademicTree();
  const programs = programOptions(tree.data);
  const { years } = useYearOptions();
  const [scope, setScope] = useState<GradingScope>(rule?.scope ?? 'institution');
  const [degreeId, setDegreeId] = useState(rule?.degreeId ?? '');
  const [programId, setProgramId] = useState(rule?.programId ?? '');
  const [academicYearId, setAcademicYearId] = useState(rule?.academicYearId ?? '');
  const [name, setName] = useState(rule?.name ?? '');
  const [changeNote, setChangeNote] = useState('');
  const [config, setConfig] = useState<GradingConfig | null>(rule?.config ?? null);
  const [presetKey, setPresetKey] = useState(presets.data?.[0]?.key ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  // Nouvelle règle : part du premier modèle proposé.
  useEffect(() => {
    if (!config && presets.data?.[0]) {
      setConfig(presets.data[0].config);
      setPresetKey(presets.data[0].key);
      if (!name) setName(presets.data[0].label);
    }
  }, [config, presets.data, name]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError(null);
    const result = await apiFetch('/grading-rules', {
      method: 'POST',
      body: {
        scope,
        degreeId: scope === 'degree' ? degreeId || null : null,
        programId: scope === 'program' ? programId || null : null,
        academicYearId: academicYearId || null,
        name,
        config,
        changeNote,
      },
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(rule ? 'Nouvelle version enregistrée.' : 'Règle enregistrée.');
    onDone(true);
  }

  if (!config)
    return presets.error ? (
      <LoadError message={presets.error.message} onRetry={presets.reload} />
    ) : (
      <Loading />
    );
  const locked = rule !== null;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <fieldset disabled={saving} className="space-y-5">
        {locked ? (
          <Alert tone="info">
            Vous créez la version {rule.version + 1} : la version {rule.version} est conservée dans
            l’historique et les calculs passés restent rattachés à leur version.
          </Alert>
        ) : (
          presets.data && (
            <SelectField
              label="Partir du modèle"
              value={presetKey}
              onChange={(e) => {
                const p = presets.data?.find((x) => x.key === e.target.value);
                if (p) {
                  setPresetKey(p.key);
                  setConfig(p.config);
                  setName(p.label);
                }
              }}
              hint={presets.data.find((p) => p.key === presetKey)?.description}
            >
              {presets.data.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </SelectField>
          )
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Nom de la règle *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
          />
          <SelectField
            label="Portée *"
            value={scope}
            onChange={(e) => setScope(e.target.value as GradingScope)}
            disabled={locked}
          >
            {GRADING_SCOPES.map((s) => (
              <option key={s} value={s}>
                {GRADING_SCOPE_LABELS[s]}
              </option>
            ))}
          </SelectField>
          {scope === 'degree' && (
            <SelectField
              label="Diplôme *"
              value={degreeId}
              onChange={(e) => setDegreeId(e.target.value)}
              disabled={locked}
              error={fieldError(error, 'degreeId')}
            >
              <option value="">Choisir…</option>
              {(tree.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </SelectField>
          )}
          {scope === 'program' && (
            <SelectField
              label="Formation *"
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              disabled={locked}
              error={fieldError(error, 'programId')}
            >
              <option value="">Choisir…</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </SelectField>
          )}
          <SelectField
            label="Année académique"
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            disabled={locked}
            hint="Vide : toutes les années (règle permanente)."
          >
            <option value="">Toutes les années</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
        </div>

        <ConfigEditor key={presetKey} config={config} onChange={setConfig} error={error} />

        <Field
          label={locked ? 'Motif de la modification *' : 'Commentaire'}
          value={changeNote}
          onChange={(e) => setChangeNote(e.target.value)}
          error={fieldError(error, 'changeNote')}
          hint="Conservé dans l’historique et le journal d’audit (ex. « Délibération du conseil pédagogique du 12/10 »)."
        />
      </fieldset>
      {error && (
        <Alert tone="error">
          {error.details ? 'Corrigez les champs signalés.' : error.message}
        </Alert>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => onDone(false)} disabled={saving}>
          Annuler
        </Button>
        <Button type="submit" loading={saving} disabled={locked && changeNote.trim() === ''}>
          {locked ? 'Enregistrer la nouvelle version' : 'Enregistrer'}
        </Button>
      </div>
    </form>
  );
}

/** Champ numérique : le texte saisi est conservé tel quel, la valeur n'est transmise que si elle est lisible. */
function NumberInput({
  label,
  value,
  onChange,
  nullable = false,
  error,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  nullable?: boolean;
  error?: string;
  hint?: string;
}) {
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','));
  return (
    <Field
      label={label}
      inputMode="decimal"
      value={text}
      error={error}
      hint={hint ?? (nullable ? 'Vide : aucun.' : undefined)}
      onChange={(e) => {
        setText(e.target.value);
        const raw = e.target.value.trim().replace(',', '.');
        if (raw === '') {
          if (nullable) onChange(null);
          return;
        }
        const n = Number(raw);
        if (Number.isFinite(n)) onChange(n);
      }}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-semibold text-navy">{title}</legend>
      {children}
    </fieldset>
  );
}

function ConfigEditor({
  config: c,
  onChange,
  error,
}: {
  config: GradingConfig;
  onChange: (c: GradingConfig) => void;
  error: ApiError | null;
}) {
  const lmd = c.system === 'lmd';
  const err = (path: string) => fieldError(error, `config.${path}`);
  const patch = <K extends keyof GradingConfig>(key: K, value: Partial<GradingConfig[K]>) =>
    onChange({
      ...c,
      [key]:
        typeof c[key] === 'object' && !Array.isArray(c[key])
          ? { ...(c[key] as object), ...(value as object) }
          : value,
    });

  return (
    <div className="space-y-4">
      <Section title="Système et barème">
        <div className="grid gap-4 sm:grid-cols-4">
          <SelectField
            label="Système"
            value={c.system}
            onChange={(e) => onChange({ ...c, system: e.target.value as GradingConfig['system'] })}
          >
            <option value="lmd">LMD (UE, crédits)</option>
            <option value="classic">Classique (coefficients)</option>
          </SelectField>
          <NumberInput
            label="Note maximale"
            value={c.scale.max}
            onChange={(v) => patch('scale', { max: v ?? 20 })}
            error={err('scale.max')}
          />
          <NumberInput
            label="Décimales"
            value={c.scale.decimals}
            onChange={(v) => patch('scale', { decimals: v ?? 2 })}
            error={err('scale.decimals')}
          />
          <SelectField
            label="Arrondi"
            value={c.scale.rounding}
            onChange={(e) =>
              patch('scale', { rounding: e.target.value as GradingConfig['scale']['rounding'] })
            }
          >
            {Object.entries(ROUNDING_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </SelectField>
        </div>
      </Section>

      <Section title="Composantes de la note d’une matière">
        {c.assessments.map((a, i) => (
          <div key={i} className="grid items-end gap-3 sm:grid-cols-[8rem_1fr_8rem_auto]">
            <Field
              label="Clé"
              value={a.key}
              onChange={(e) =>
                onChange({
                  ...c,
                  assessments: c.assessments.map((x, j) =>
                    j === i ? { ...x, key: e.target.value } : x,
                  ),
                })
              }
              error={err(`assessments.${i}.key`)}
            />
            <Field
              label="Libellé"
              value={a.label}
              onChange={(e) =>
                onChange({
                  ...c,
                  assessments: c.assessments.map((x, j) =>
                    j === i ? { ...x, label: e.target.value } : x,
                  ),
                })
              }
              error={err(`assessments.${i}.label`)}
            />
            <NumberInput
              label="Poids"
              value={a.weight}
              onChange={(v) =>
                onChange({
                  ...c,
                  assessments: c.assessments.map((x, j) =>
                    j === i ? { ...x, weight: v ?? 0 } : x,
                  ),
                })
              }
              error={err(`assessments.${i}.weight`)}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={c.assessments.length <= 1}
              onClick={() =>
                onChange({ ...c, assessments: c.assessments.filter((_, j) => j !== i) })
              }
            >
              Retirer
            </Button>
          </div>
        ))}
        {err('assessments') && <p className="text-sm text-danger">{err('assessments')}</p>}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={<Plus className="size-4" />}
            disabled={c.assessments.length >= 10}
            onClick={() =>
              onChange({
                ...c,
                assessments: [
                  ...c.assessments,
                  {
                    key: `note${c.assessments.length + 1}`,
                    label: 'Nouvelle composante',
                    weight: 1,
                  },
                ],
              })
            }
          >
            Ajouter une composante
          </Button>
          <div className="w-full sm:w-80">
            <SelectField
              label="Composante non saisie"
              value={c.missingAssessment}
              onChange={(e) =>
                onChange({
                  ...c,
                  missingAssessment: e.target.value as GradingConfig['missingAssessment'],
                })
              }
            >
              {Object.entries(MISSING_LABELS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
      </Section>

      <Section title="Matière">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberInput
            label="Moyenne d’acquisition"
            value={c.subject.passMark}
            onChange={(v) => patch('subject', { passMark: v ?? 0 })}
            error={err('subject.passMark')}
          />
          <NumberInput
            label="Note éliminatoire (strictement en dessous)"
            value={c.subject.eliminatoryMark}
            nullable
            onChange={(v) => patch('subject', { eliminatoryMark: v })}
            error={err('subject.eliminatoryMark')}
          />
        </div>
      </Section>

      {lmd && (
        <Section title="Unité d’enseignement">
          <div className="grid items-end gap-4 sm:grid-cols-3">
            <SelectField
              label="Pondération des matières"
              value={c.unit.average}
              onChange={(e) =>
                patch('unit', { average: e.target.value as 'coefficient' | 'credits' })
              }
            >
              <option value="coefficient">Coefficients</option>
              <option value="credits">Crédits</option>
            </SelectField>
            <NumberInput
              label="Moyenne de validation"
              value={c.unit.passMark}
              onChange={(v) => patch('unit', { passMark: v ?? 0 })}
              error={err('unit.passMark')}
            />
            <CheckboxField
              label="Compensation entre matières"
              checked={c.unit.compensation}
              onChange={(v) => patch('unit', { compensation: v })}
            />
          </div>
        </Section>
      )}

      <Section title={lmd ? 'Semestre' : 'Période'}>
        <div className="grid items-end gap-4 sm:grid-cols-2">
          <SelectField
            label={lmd ? 'Pondération des UE' : 'Pondération des matières'}
            value={c.period.average}
            onChange={(e) =>
              patch('period', { average: e.target.value as 'coefficient' | 'credits' })
            }
          >
            <option value="coefficient">Coefficients</option>
            <option value="credits">Crédits</option>
          </SelectField>
          <NumberInput
            label="Moyenne de validation"
            value={c.period.passMark}
            onChange={(v) => patch('period', { passMark: v ?? 0 })}
            error={err('period.passMark')}
          />
          <CheckboxField
            label={lmd ? 'Compensation entre UE' : 'Compensation entre matières'}
            checked={c.period.compensation}
            onChange={(v) => patch('period', { compensation: v })}
          />
          {lmd && (
            <NumberInput
              label="Plancher de compensation d’une UE"
              value={c.period.compensationFloor}
              nullable
              onChange={(v) => patch('period', { compensationFloor: v })}
              error={err('period.compensationFloor')}
            />
          )}
        </div>
      </Section>

      <Section title="Année">
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <NumberInput
            label="Moyenne annuelle de validation"
            value={c.year.passMark}
            onChange={(v) => patch('year', { passMark: v ?? 0 })}
            error={err('year.passMark')}
          />
          <CheckboxField
            label="Compensation entre périodes"
            checked={c.year.compensation}
            onChange={(v) => patch('year', { compensation: v })}
          />
          <SelectField
            label="Moyenne annuelle"
            value={c.year.periodWeight ?? 'basis'}
            onChange={(e) => patch('year', { periodWeight: e.target.value as 'basis' | 'equal' })}
          >
            <option value="basis">Périodes pondérées (comme les UE)</option>
            <option value="equal">Moyenne simple des périodes</option>
          </SelectField>
          {lmd && (
            <NumberInput
              label="Passage avec dettes (% des crédits)"
              value={c.year.conditionalCreditsPercent}
              nullable
              onChange={(v) =>
                patch('year', { conditionalCreditsPercent: v === null ? null : Math.round(v) })
              }
              error={err('year.conditionalCreditsPercent')}
              hint="Vide : tous les crédits sont exigés."
            />
          )}
        </div>
        {lmd && (
          <CheckboxField
            label="UE capitalisées (acquises définitivement en cas de redoublement)"
            checked={c.capitalizeUnits}
            onChange={(v) => onChange({ ...c, capitalizeUnits: v })}
          />
        )}
      </Section>

      <Section title="Seconde session (rattrapage)">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Note retenue"
            value={c.retake.policy}
            onChange={(e) =>
              patch('retake', { policy: e.target.value as GradingConfig['retake']['policy'] })
            }
          >
            {Object.entries(RETAKE_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </SelectField>
          {hasCap(c.retake.policy) && (
            <NumberInput
              label="Plafond"
              value={c.retake.cap}
              nullable
              onChange={(v) => patch('retake', { cap: v })}
              error={err('retake.cap')}
            />
          )}
        </div>
      </Section>
    </div>
  );
}

// ─── Règle applicable ──────────────────────────────────────────────────────────

function ResolveCard() {
  const tree = useAcademicTree();
  const programs = programOptions(tree.data);
  const { years, selected } = useYearOptions();
  const [programId, setProgramId] = useState('');
  const [yearId, setYearId] = useState('');
  useEffect(() => {
    if (!yearId && selected) setYearId(selected.id);
  }, [selected, yearId]);
  const pid = programId || programs[0]?.id || '';
  const resolved = useApi<ResolvedGradingRule>(
    pid
      ? `/grading-rules/resolve?programId=${pid}${yearId ? `&academicYearId=${yearId}` : ''}`
      : null,
  );

  if (programs.length === 0) return null;
  return (
    <Card
      title="Règle applicable à une formation"
      description="Vérifiez quelle règle sera utilisée pour calculer les résultats d’une formation une année donnée."
    >
      <div className="filter-row flex flex-wrap items-end gap-3">
        <div className="w-64">
          <SelectField label="Formation" value={pid} onChange={(e) => setProgramId(e.target.value)}>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="w-44">
          <SelectField label="Année" value={yearId} onChange={(e) => setYearId(e.target.value)}>
            <option value="">Sans année</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="min-h-10 flex-1 text-sm">
          {resolved.loading && !resolved.data ? (
            <span className="text-muted">Recherche…</span>
          ) : resolved.error ? (
            <span className="text-danger">{resolved.error.message}</span>
          ) : resolved.data?.rule ? (
            <span className="text-navy">
              <span className="font-semibold">{resolved.data.rule.name}</span> (v
              {resolved.data.rule.version}) — {resolved.data.source}
            </span>
          ) : (
            <Alert tone="warning">
              Aucune règle ne s’applique : les résultats ne pourront pas être calculés.
            </Alert>
          )}
        </div>
      </div>
    </Card>
  );
}

// ─── Simulateur ────────────────────────────────────────────────────────────────

type Marks = Record<string, Record<string, string>>;

/** Calcule des résultats sur des notes fictives, avec la structure d'une maquette ; rien n'est enregistré. */
function Simulator({ rules }: { rules: GradingRuleDto[] }) {
  const { selected } = useYearOptions();
  const curricula = useApi<PaginatedResult<CurriculumSummary>>(
    selected ? `/curricula?pageSize=100&academicYearId=${selected.id}` : null,
  );
  const [ruleId, setRuleId] = useState('');
  const [curriculumId, setCurriculumId] = useState('');
  const [levelId, setLevelId] = useState('');
  const rule = rules.find((r) => r.id === (ruleId || rules[0]?.id));
  const cid = curriculumId || curricula.data?.data[0]?.id || '';
  const detail = useApi<CurriculumDetail>(cid ? `/curricula/${cid}` : null);
  const lid = levelId || detail.data?.levels[0]?.id || '';
  const structure = useApi<GradingPeriod[]>(
    cid && lid ? `/curricula/${cid}/grading-structure?levelId=${lid}` : null,
  );
  const [marks, setMarks] = useState<Marks>({});
  const [retakes, setRetakes] = useState<Record<string, string>>({});
  const [result, setResult] = useState<GradingResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    setMarks({});
    setRetakes({});
    setResult(null);
  }, [cid, lid, rule?.id]);

  if (rules.length === 0) return null;

  async function run() {
    if (!rule || !structure.data) return;
    setRunning(true);
    setError(null);
    const toMark = (v: string | undefined): MarkValue => {
      const t = (v ?? '').trim();
      if (t === '') return null;
      if (t.toUpperCase() === 'ABS') return 'ABS';
      return t.replace(',', '.');
    };
    const result = await apiFetch<GradingResult>('/grading-rules/simulate', {
      method: 'POST',
      body: {
        config: rule.config,
        periods: structure.data,
        marks: Object.fromEntries(
          Object.entries(marks).map(([sid, m]) => [
            sid,
            Object.fromEntries(Object.entries(m).map(([k, v]) => [k, toMark(v)])),
          ]),
        ),
        retakeMarks: Object.fromEntries(
          Object.entries(retakes).map(([sid, v]) => [sid, toMark(v)]),
        ),
      },
    });
    setRunning(false);
    if (!result.ok) {
      setError(result.error);
      setResult(null);
      return;
    }
    setResult(result.data);
  }

  const assessments = rule?.config.assessments ?? [];
  return (
    <Card
      title="Simulateur"
      description="Saisissez des notes fictives sur une maquette de l’année pour vérifier le comportement d’une règle (compensation, dettes, rattrapage). Rien n’est enregistré. « ABS » = absent."
    >
      <div className="space-y-4">
        <div className="filter-row flex flex-wrap items-end gap-3">
          <div className="w-64">
            <SelectField
              label="Règle"
              value={rule?.id ?? ''}
              onChange={(e) => setRuleId(e.target.value)}
            >
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (v{r.version})
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-full sm:w-72">
            <SelectField
              label="Maquette"
              value={cid}
              onChange={(e) => {
                setCurriculumId(e.target.value);
                setLevelId('');
              }}
              hint={
                curricula.data && curricula.data.data.length === 0
                  ? 'Aucune maquette pour l’année sélectionnée.'
                  : undefined
              }
            >
              {(curricula.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.programName}
                  {c.specializationName ? ` — ${c.specializationName}` : ''} ({c.academicYearName})
                </option>
              ))}
            </SelectField>
          </div>
          <div className="w-48">
            <SelectField label="Niveau" value={lid} onChange={(e) => setLevelId(e.target.value)}>
              {(detail.data?.levels ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </SelectField>
          </div>
        </div>

        {structure.loading && !structure.data ? (
          <Loading />
        ) : structure.error ? (
          <LoadError message={structure.error.message} onRetry={structure.reload} />
        ) : !structure.data || structure.data.every((p) => p.units.length === 0) ? (
          cid && (
            <p className="text-sm text-muted">Ce niveau n’a encore aucune UE dans la maquette.</p>
          )
        ) : (
          <>
            <Table>
              <THead>
                <Tr>
                  <Th>Matière</Th>
                  {assessments.map((a) => (
                    <Th key={a.key} align="right">
                      {a.label} ({frNumber(a.weight)})
                    </Th>
                  ))}
                  <Th align="right">Rattrapage</Th>
                </Tr>
              </THead>
              <tbody>
                {structure.data.flatMap((p) =>
                  p.units.flatMap((u) =>
                    u.subjects.map((s, i) => (
                      <Tr key={s.id}>
                        <Td>
                          {i === 0 && (
                            <div className="text-xs font-medium text-muted">
                              {p.label} · {u.label}
                            </div>
                          )}
                          <span className="text-navy">{s.label}</span>
                        </Td>
                        {assessments.map((a) => (
                          <Td key={a.key} align="right">
                            <input
                              aria-label={`${s.label} — ${a.label}`}
                              className="h-8 w-20 rounded-md border border-line px-2 text-right text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                              value={marks[s.id]?.[a.key] ?? ''}
                              onChange={(e) =>
                                setMarks((m) => ({
                                  ...m,
                                  [s.id]: { ...m[s.id], [a.key]: e.target.value },
                                }))
                              }
                            />
                          </Td>
                        ))}
                        <Td align="right">
                          <input
                            aria-label={`${s.label} — rattrapage`}
                            className="h-8 w-20 rounded-md border border-line px-2 text-right text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            value={retakes[s.id] ?? ''}
                            onChange={(e) => setRetakes((r) => ({ ...r, [s.id]: e.target.value }))}
                          />
                        </Td>
                      </Tr>
                    )),
                  ),
                )}
              </tbody>
            </Table>
            <div className="flex justify-end">
              <Button
                icon={<Calculator className="size-4" />}
                loading={running}
                onClick={() => void run()}
              >
                Calculer
              </Button>
            </div>
          </>
        )}

        {error && <Alert tone="error">{error.message}</Alert>}
        {result && <SimulationResult result={result} />}
      </div>
    </Card>
  );
}

const statusTone = (s: string) =>
  s === 'validated' || s === 'admitted'
    ? 'success'
    : s === 'compensated' || s === 'capitalized' || s === 'admitted_with_debts'
      ? 'info'
      : s === 'incomplete'
        ? 'warning'
        : 'danger';

function SimulationResult({ result }: { result: GradingResult }) {
  return (
    <div className="space-y-4 rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted">Décision</span>
        <Badge tone={statusTone(result.decision)}>{YEAR_DECISION_LABELS[result.decision]}</Badge>
        <span className="text-sm text-navy">
          Moyenne annuelle : <span className="font-semibold">{frNumber(result.average)}</span>
        </span>
        {result.system === 'lmd' && (
          <span className="text-sm text-navy">
            Crédits : <span className="font-semibold">{result.creditsEarned}</span> /{' '}
            {result.credits}
          </span>
        )}
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>Élément</Th>
            <Th align="right">Moyenne</Th>
            {result.system === 'lmd' && <Th align="right">Crédits</Th>}
            <Th>Résultat</Th>
          </Tr>
        </THead>
        <tbody>
          {result.periods.flatMap((p) => [
            <Tr key={p.id}>
              <Td>
                <span className="font-semibold text-navy">{p.label}</span>
              </Td>
              <Td align="right">
                <span className="font-semibold">{frNumber(p.average)}</span>
              </Td>
              {result.system === 'lmd' && (
                <Td align="right">
                  {p.creditsEarned} / {p.credits}
                </Td>
              )}
              <Td>
                <Badge tone={statusTone(p.status)}>{PERIOD_STATUS_LABELS[p.status]}</Badge>
              </Td>
            </Tr>,
            ...p.units.flatMap((u) => [
              <Tr key={u.id}>
                <Td>
                  <span className="pl-4 font-medium text-navy">{u.label}</span>
                </Td>
                <Td align="right">{frNumber(u.average)}</Td>
                {result.system === 'lmd' && (
                  <Td align="right">
                    {u.creditsEarned} / {u.credits}
                  </Td>
                )}
                <Td>
                  <Badge tone={statusTone(u.status)}>{UNIT_STATUS_LABELS[u.status]}</Badge>
                </Td>
              </Tr>,
              ...u.subjects.map((s) => (
                <Tr key={`${u.id}-${s.id}`}>
                  <Td>
                    <span className="pl-8 text-muted">{s.label}</span>
                    {s.retakeApplied && (
                      <span className="ml-2 text-xs text-muted">
                        (rattrapage, 1re session : {frNumber(s.firstSessionAverage)})
                      </span>
                    )}
                    {s.eliminatory && (
                      <span className="ml-2 text-xs text-danger">note éliminatoire</span>
                    )}
                  </Td>
                  <Td align="right">{frNumber(s.average)}</Td>
                  {result.system === 'lmd' && <Td />}
                  <Td>
                    <span className="text-xs text-muted">{SUBJECT_STATUS_LABELS[s.status]}</span>
                  </Td>
                </Tr>
              )),
            ]),
          ])}
        </tbody>
      </Table>
      {result.notes.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-navy">Explication du calcul</h3>
          <ol className="list-decimal space-y-0.5 pl-5 text-sm text-muted">
            {result.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

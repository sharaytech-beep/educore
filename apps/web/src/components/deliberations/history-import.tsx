'use client';

import {
  HISTORY_IMPORT_PHASE_LABELS,
  HISTORY_IMPORT_PHASES,
  HISTORY_TRAILER_ROLE_LABELS,
  HISTORY_UNIT_ROLE_LABELS,
  type GradingRuleDto,
  type HistoryAnalysisDto,
  type HistoryCounterDto,
  type AcademicYearOption,
  type HistoryImportMapping,
  type HistoryImportPhase,
  type HistoryImportSetup,
  type HistoryImportStepDto,
  type PaginatedResult,
  type ProgramDetail,
  type ProgramDto,
  type HistorySemesterDto,
  type HistoryTrailerRole,
  type HistoryUnitRole,
} from '@educore/validation';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Database,
  FileSearch,
  GitCompare,
  Loader2,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { KpiCard } from '@/components/ui/kpi-card';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { apiFetch, apiForm } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const percent = (c: HistoryCounterDto) =>
  c.checked === 0 ? '—' : `${Math.floor((c.equal / c.checked) * 1000) / 10} %`.replace('.', ',');
const frNumber = (v: number) => String(v).replace('.', ',');

/**
 * Import d'une promotion depuis l'Excel de l'établissement (docs/modules/24-import-promotions.md), étape 1 : analyse.
 * EDUCORE lit le classeur selon la correspondance (proposée puis modifiable), déduit la maquette, recalcule avec la règle
 * choisie et compare au fichier. Rien n'est enregistré à cette étape.
 */
export function HistoryImport() {
  const [file, setFile] = useState<File | null>(null);
  const [rules, setRules] = useState<GradingRuleDto[]>([]);
  const [ruleId, setRuleId] = useState('');
  const [mapping, setMapping] = useState<HistoryImportMapping | null>(null);
  const [analysis, setAnalysis] = useState<HistoryAnalysisDto | null>(null);
  /** Règle utilisée par la dernière analyse : l'enregistrement reprend exactement ce qui a été vérifié. */
  const [analyzedRuleId, setAnalyzedRuleId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void apiFetch<GradingRuleDto[]>('/grading-rules').then((res) => {
      if (!res.ok) return;
      const current = res.data.filter((r) => !r.supersededAt);
      setRules(current);
      if (current.length === 1) setRuleId(current[0]!.id);
    });
  }, []);

  async function analyze(withMapping: HistoryImportMapping | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('file', file);
    if (ruleId) form.append('gradingRuleId', ruleId);
    if (withMapping) form.append('mapping', JSON.stringify(withMapping));
    const res = await apiForm<HistoryAnalysisDto>('/history-imports/analyze', form);
    setBusy(false);
    if (!res.ok) return setError(res.error.message);
    setAnalysis(res.data);
    setMapping(res.data.mapping);
    setAnalyzedRuleId(ruleId);
  }

  return (
    <div className="space-y-6">
      <Card
        title="Classeur de la promotion"
        description="Le fichier de l’école tel quel : un onglet par semestre, une ligne par étudiant. Rien n’est enregistré à cette étape."
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-navy">Fichier Excel (.xlsx)</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setAnalysis(null);
                setMapping(null);
                setAnalyzedRuleId('');
              }}
              className="block w-full text-sm text-navy file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary"
            />
          </div>
          <SelectField
            label="Règle de calcul"
            value={ruleId}
            onChange={(e) => setRuleId(e.target.value)}
            hint="EDUCORE recalcule les résultats avec cette règle et les compare au fichier."
          >
            <option value="">Sans recalcul</option>
            {rules.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.programName ? ` — ${r.programName}` : ''}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            loading={busy}
            disabled={!file}
            icon={<FileSearch className="size-4" />}
            onClick={() => void analyze(mapping)}
          >
            {analysis ? 'Analyser à nouveau' : 'Analyser le fichier'}
          </Button>
        </div>
        {error && (
          <Alert tone="error" className="mt-4">
            {error}
          </Alert>
        )}
      </Card>

      {analysis && !analysis.mapping && (
        <Alert tone="warning">
          La forme du classeur n’a pas été reconnue. Indiquez ci-dessous les onglets de semestres et
          la disposition des colonnes, puis analysez à nouveau.
        </Alert>
      )}

      {analysis && (
        <MappingCard
          analysis={analysis}
          mapping={mapping}
          onChange={setMapping}
          busy={busy}
          onApply={() => void analyze(mapping)}
        />
      )}

      {analysis?.mapping && <Results analysis={analysis} />}

      {analysis?.mapping && file && (
        <RecordCard
          file={file}
          analysis={analysis}
          mapping={analysis.mapping}
          ruleId={analyzedRuleId}
        />
      )}
    </div>
  );
}

// ─── Enregistrement ───

type YearSetup = HistoryImportSetup['years'][number];
type StepState = { year: number; phase: HistoryImportPhase } & (
  | { status: 'running' }
  | { status: 'done' | 'blocked'; result: HistoryImportStepDto }
  | { status: 'error'; message: string }
);

/**
 * Étape 2 : enregistrement de la promotion analysée. Pour chaque année du cursus, dans l'ordre : classe et maquette,
 * étudiants, notes, délibérations (calculées par EDUCORE puis validées), clôture de l'année. Chaque étape peut être
 * relancée sans doublon : en cas d'arrêt, corrigez puis cliquez à nouveau sur « Enregistrer ».
 */
function RecordCard({
  file,
  analysis,
  mapping,
  ruleId,
}: {
  file: File;
  analysis: HistoryAnalysisDto;
  mapping: HistoryImportMapping;
  ruleId: string;
}) {
  const cursusYears = [...new Set(analysis.semesters.map((s) => s.year))].sort((a, b) => a - b);
  const programs = useApi<PaginatedResult<ProgramDto>>('/programs?pageSize=100&sort=name');
  const years = useApi<{ years: AcademicYearOption[] }>('/academic-years/options');
  const [programId, setProgramId] = useState('');
  const program = useApi<ProgramDetail>(programId ? `/programs/${programId}` : null);
  const [president, setPresident] = useState('');
  const [rows, setRows] = useState<Record<number, Partial<YearSetup>>>({});
  const [steps, setSteps] = useState<StepState[]>([]);
  const [running, setRunning] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const levels = [...(program.data?.levels ?? [])].sort((a, b) => a.rank - b.rank);
  const yearOptions = [...(years.data?.years ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  // Niveau proposé : celui dont le rang est l'année du cursus ; classe : code et nom tirés de la formation.
  useEffect(() => {
    if (!program.data) return;
    const p = program.data;
    setRows((prev) =>
      Object.fromEntries(
        cursusYears.map((y) => {
          const level = p.levels.find((l) => l.rank === y);
          return [
            y,
            {
              ...prev[y],
              levelId: level?.id ?? '',
              classCode: prev[y]?.classCode || `${p.code}${y}`,
              className: prev[y]?.className || `${p.code} ${level?.code ?? y}`,
            },
          ];
        }),
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [program.data]);

  const set = (year: number, patch: Partial<YearSetup>) =>
    setRows((prev) => ({ ...prev, [year]: { ...prev[year], ...patch } }));

  const complete = (y: number): y is number => {
    const r = rows[y];
    return !!(r?.academicYearId && r.levelId && r.classCode?.trim() && r.className?.trim());
  };
  const ready = !!ruleId && !!programId && president.trim() !== '' && cursusYears.every(complete);
  const yearName = (id: string | undefined) => yearOptions.find((y) => y.id === id)?.name ?? '';

  async function record() {
    setConfirm(false);
    setRunning(true);
    setSteps([]);
    const setup: HistoryImportSetup = {
      programId,
      gradingRuleId: ruleId,
      juryPresident: president.trim(),
      years: cursusYears.map((year) => ({ year, ...(rows[year] as Omit<YearSetup, 'year'>) })),
    };
    const update = (state: StepState) =>
      setSteps((prev) => [
        ...prev.filter((s) => !(s.year === state.year && s.phase === state.phase)),
        state,
      ]);
    outer: for (const year of cursusYears) {
      for (const phase of HISTORY_IMPORT_PHASES) {
        update({ year, phase, status: 'running' });
        const form = new FormData();
        form.append('file', file);
        form.append('mapping', JSON.stringify(mapping));
        form.append('setup', JSON.stringify(setup));
        form.append('year', String(year));
        form.append('phase', phase);
        const res = await apiForm<HistoryImportStepDto>('/history-imports/run', form);
        if (!res.ok) {
          update({ year, phase, status: 'error', message: res.error.message });
          break outer;
        }
        update({ year, phase, status: res.data.blocked ? 'blocked' : 'done', result: res.data });
        if (res.data.blocked) break outer;
      }
    }
    setRunning(false);
  }

  const total = cursusYears.length * HISTORY_IMPORT_PHASES.length;
  const done = steps.filter((s) => s.status === 'done').length;
  const stopped = steps.find((s) => s.status === 'error' || s.status === 'blocked');

  return (
    <Card
      title="Enregistrer la promotion"
      description="Pour chaque année : classe et maquette, étudiants (avec les matricules du fichier), notes validées, délibérations calculées par EDUCORE puis validées, clôture de l’année. Aucune facture ni notification n’est envoyée."
    >
      {!ruleId ? (
        <Alert tone="warning">
          Choisissez la règle de calcul de la formation et analysez à nouveau : l’enregistrement
          reprend la règle vérifiée par l’analyse.
        </Alert>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectField
              label="Formation"
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              hint="La règle choisie doit être celle qui s’applique à cette formation."
            >
              <option value="">Choisir…</option>
              {(programs.data?.data ?? [])
                .filter((p) => !p.archivedAt)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.code})
                  </option>
                ))}
            </SelectField>
            <Field
              label="Président du jury"
              value={president}
              onChange={(e) => setPresident(e.target.value)}
              hint="Inscrit sur les délibérations importées."
            />
          </div>

          {programId && (
            <Table>
              <THead>
                <Tr>
                  <Th>Année du cursus</Th>
                  <Th>Année académique</Th>
                  <Th>Niveau</Th>
                  <Th>Code de la classe</Th>
                  <Th>Nom de la classe</Th>
                </Tr>
              </THead>
              <tbody>
                {cursusYears.map((y) => {
                  const r = rows[y] ?? {};
                  const sems = analysis.semesters.filter((s) => s.year === y);
                  return (
                    <Tr key={y}>
                      <Td className="font-medium text-navy">
                        Année {y}
                        <span className="block text-xs font-normal text-muted">
                          {sems.map((s) => `S${(s.year - 1) * 2 + s.semester}`).join(', ')}
                        </span>
                      </Td>
                      <Td>
                        <select
                          aria-label={`Année académique de l’année ${y}`}
                          className="rounded-md border border-line bg-white px-2 py-1 text-sm text-navy"
                          value={r.academicYearId ?? ''}
                          onChange={(e) => set(y, { academicYearId: e.target.value })}
                        >
                          <option value="">Choisir…</option>
                          {yearOptions.map((o) => (
                            <option key={o.id} value={o.id} disabled={o.status === 'closed'}>
                              {o.name}
                              {o.status === 'closed' ? ' (close)' : ''}
                            </option>
                          ))}
                        </select>
                      </Td>
                      <Td>
                        <select
                          aria-label={`Niveau de l’année ${y}`}
                          className="rounded-md border border-line bg-white px-2 py-1 text-sm text-navy"
                          value={r.levelId ?? ''}
                          onChange={(e) => set(y, { levelId: e.target.value })}
                        >
                          <option value="">Choisir…</option>
                          {levels.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </Td>
                      <Td>
                        <input
                          aria-label={`Code de la classe de l’année ${y}`}
                          className="w-32 rounded-md border border-line bg-white px-2 py-1 text-sm text-navy"
                          maxLength={20}
                          value={r.classCode ?? ''}
                          onChange={(e) => set(y, { classCode: e.target.value })}
                        />
                      </Td>
                      <Td>
                        <input
                          aria-label={`Nom de la classe de l’année ${y}`}
                          className="w-full min-w-48 rounded-md border border-line bg-white px-2 py-1 text-sm text-navy"
                          maxLength={150}
                          value={r.className ?? ''}
                          onChange={(e) => set(y, { className: e.target.value })}
                        />
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!ready || running}
              loading={running}
              icon={<Database className="size-4" />}
              onClick={() => setConfirm(true)}
            >
              {steps.length > 0 ? 'Reprendre l’enregistrement' : 'Enregistrer la promotion'}
            </Button>
            {steps.length > 0 && (
              <span className="text-sm text-muted">
                {done} étape(s) sur {total}
              </span>
            )}
          </div>

          {stopped && !running && (
            <Alert tone={stopped.status === 'error' ? 'error' : 'warning'}>
              Enregistrement arrêté à l’année {stopped.year}, étape «{' '}
              {HISTORY_IMPORT_PHASE_LABELS[stopped.phase]} ». Corrigez le point signalé puis
              reprenez : les étapes déjà faites ne sont pas refaites en double.
            </Alert>
          )}
          {!stopped && !running && done === total && total > 0 && (
            <Alert tone="success">
              Promotion enregistrée : résultats calculés par EDUCORE et validés pour toutes les
              années. Les relevés, attestations et diplômes se génèrent depuis les délibérations.
            </Alert>
          )}

          {steps.length > 0 && (
            <StepList steps={steps} yearName={(y) => yearName(rows[y]?.academicYearId)} />
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirm}
        title="Enregistrer la promotion ?"
        message={
          <p>
            EDUCORE va créer les classes, les maquettes, {analysis.students.length} dossiers
            d’étudiants (s’ils n’existent pas déjà), leurs notes validées et verrouillées, puis
            calculer et valider les délibérations de {cursusYears.length} année(s). Les notes
            validées ne se modifient ensuite que par une correction tracée.
          </p>
        }
        confirmLabel="Enregistrer"
        onConfirm={() => void record()}
        onClose={() => setConfirm(false)}
      />
    </Card>
  );
}

function StepList({ steps, yearName }: { steps: StepState[]; yearName: (year: number) => string }) {
  const years = [...new Set(steps.map((s) => s.year))].sort((a, b) => a - b);
  return (
    <div className="space-y-4">
      {years.map((y) => (
        <div key={y}>
          <h3 className="mb-2 text-sm font-semibold text-navy">
            Année {y}
            {yearName(y) ? ` · ${yearName(y)}` : ''}
          </h3>
          <ol className="space-y-2">
            {HISTORY_IMPORT_PHASES.map((phase) => {
              const s = steps.find((x) => x.year === y && x.phase === phase);
              return (
                <li key={phase} className="flex gap-3 rounded-lg border border-line px-3 py-2">
                  <StepIcon state={s} />
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-navy">{HISTORY_IMPORT_PHASE_LABELS[phase]}</p>
                    {s?.status === 'error' && <p className="text-danger">{s.message}</p>}
                    {(s?.status === 'done' || s?.status === 'blocked') && (
                      <>
                        <p className="text-muted">{s.result.summary}</p>
                        {s.result.warnings.length > 0 && (
                          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-navy">
                            {s.result.warnings.map((w, i) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

function StepIcon({ state }: { state: StepState | undefined }) {
  if (!state) return <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted" />;
  if (state.status === 'running')
    return <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />;
  if (state.status === 'done')
    return <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />;
  if (state.status === 'blocked')
    return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />;
  return <XCircle className="mt-0.5 size-4 shrink-0 text-danger" />;
}

// ─── Correspondance ───

function MappingCard({
  analysis,
  mapping,
  onChange,
  busy,
  onApply,
}: {
  analysis: HistoryAnalysisDto;
  mapping: HistoryImportMapping | null;
  onChange: (m: HistoryImportMapping) => void;
  busy: boolean;
  onApply: () => void;
}) {
  const m: HistoryImportMapping = mapping ?? {
    headerRow: 1,
    identity: { matricule: '', lastName: '', firstName: '', identityLine: null },
    semesters: [],
    block: { startsWith: '', roles: ['unitExam', 'retake', 'mark'], unitCodePattern: 'UE{ue}M' },
    trailer: { startsWith: '', roles: [] },
    absentText: '-',
    retakeFromMark: false,
  };
  const headers = [...new Set(analysis.sheets.flatMap((s) => s.headers))].filter(Boolean);
  const semesterOf = (sheet: string) => m.semesters.find((s) => s.sheet === sheet);
  const setSemester = (sheet: string, value: string) => {
    const others = m.semesters.filter((s) => s.sheet !== sheet);
    if (!value) return onChange({ ...m, semesters: others });
    const [year, semester] = value.split('.').map(Number) as [number, number];
    onChange({
      ...m,
      semesters: [...others, { sheet, year, semester }].sort(
        (a, b) => a.year - b.year || a.semester - b.semester,
      ),
    });
  };
  const identity = (
    key: keyof HistoryImportMapping['identity'],
    label: string,
    optional = false,
  ) => (
    <SelectField
      label={label}
      value={m.identity[key] ?? ''}
      onChange={(e) =>
        onChange({
          ...m,
          identity: { ...m.identity, [key]: e.target.value || (optional ? null : '') },
        })
      }
    >
      <option value="">{optional ? 'Aucune' : 'Choisir…'}</option>
      {headers.map((h) => (
        <option key={h} value={h}>
          {h}
        </option>
      ))}
    </SelectField>
  );

  return (
    <Card
      title="Correspondance des colonnes"
      description="Proposée d’après le fichier ; modifiez-la si l’école présente ses notes autrement."
      actions={
        <Button
          variant="secondary"
          loading={busy}
          icon={<RefreshCw className="size-4" />}
          onClick={onApply}
        >
          Appliquer
        </Button>
      }
    >
      <div className="space-y-6">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-navy">Onglets</h3>
          <Table>
            <THead>
              <Tr>
                <Th>Onglet</Th>
                <Th align="right">Lignes</Th>
                <Th>Contenu</Th>
              </Tr>
            </THead>
            <tbody>
              {analysis.sheets.map((s) => {
                const sem = semesterOf(s.name);
                return (
                  <Tr key={s.name}>
                    <Td className="font-medium text-navy">{s.name}</Td>
                    <Td align="right">{s.rows}</Td>
                    <Td>
                      <select
                        aria-label={`Contenu de l’onglet ${s.name}`}
                        className="rounded-md border border-line bg-white px-2 py-1 text-sm text-navy"
                        value={sem ? `${sem.year}.${sem.semester}` : ''}
                        onChange={(e) => setSemester(s.name, e.target.value)}
                      >
                        <option value="">Non importé</option>
                        {[1, 2, 3, 4, 5].flatMap((year) =>
                          [1, 2].map((semester) => (
                            <option key={`${year}.${semester}`} value={`${year}.${semester}`}>
                              Année {year}, semestre {semester} (S{(year - 1) * 2 + semester})
                            </option>
                          )),
                        )}
                      </select>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          {identity('matricule', 'Matricule')}
          {identity('lastName', 'Nom')}
          {identity('firstName', 'Prénom')}
          {identity('identityLine', 'Ligne d’identité', true)}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Field
            label="Note absente écrite"
            value={m.absentText}
            onChange={(e) => onChange({ ...m, absentText: e.target.value })}
            hint="Compte 0, comme dans le fichier."
          />
          <div className="flex items-end pb-2 md:col-span-2">
            <LabeledSwitch
              checked={m.retakeFromMark}
              onChange={(v) => onChange({ ...m, retakeFromMark: v })}
              label="La colonne de rattrapage n’indique que sa présence : lire la note retenue dans la note de l’UE"
            />
          </div>
        </div>

        <details className="rounded-lg border border-line p-4">
          <summary className="cursor-pointer text-sm font-semibold text-navy">
            Disposition des blocs d’UE et de la fin de ligne
          </summary>
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted">
              Les colonnes des EC (codes des matières) précèdent chaque bloc d’UE. Un bloc commence
              à la première colonne dont l’en-tête commence par le texte indiqué ; ses colonnes
              suivent l’ordre ci-dessous.
            </p>
            <div className="grid gap-4 md:grid-cols-3">
              <Field
                label="Un bloc d’UE commence par"
                value={m.block.startsWith}
                onChange={(e) =>
                  onChange({ ...m, block: { ...m.block, startsWith: e.target.value } })
                }
              />
              <Field
                label="Code de l’UE lu dans la note"
                value={m.block.unitCodePattern}
                onChange={(e) =>
                  onChange({ ...m, block: { ...m.block, unitCodePattern: e.target.value } })
                }
                hint="{ue} marque le code, ex. UE{ue}M."
              />
              <Field
                label="La fin de ligne commence par"
                value={m.trailer.startsWith}
                onChange={(e) =>
                  onChange({ ...m, trailer: { ...m.trailer, startsWith: e.target.value } })
                }
              />
            </div>
            <RoleList
              title="Colonnes d’un bloc d’UE"
              roles={m.block.roles}
              labels={HISTORY_UNIT_ROLE_LABELS}
              onChange={(roles) =>
                onChange({ ...m, block: { ...m.block, roles: roles as HistoryUnitRole[] } })
              }
            />
            <RoleList
              title="Colonnes de fin de ligne"
              roles={m.trailer.roles}
              labels={HISTORY_TRAILER_ROLE_LABELS}
              onChange={(roles) =>
                onChange({ ...m, trailer: { ...m.trailer, roles: roles as HistoryTrailerRole[] } })
              }
            />
          </div>
        </details>
      </div>
    </Card>
  );
}

function RoleList({
  title,
  roles,
  labels,
  onChange,
}: {
  title: string;
  roles: string[];
  labels: Record<string, string>;
  onChange: (roles: string[]) => void;
}) {
  return (
    <div>
      <h4 className="mb-2 text-sm font-medium text-navy">{title}</h4>
      <ol className="flex flex-wrap gap-2">
        {roles.map((role, i) => (
          <li key={i} className="flex items-center gap-1">
            <span className="text-xs text-muted">{i + 1}.</span>
            <select
              aria-label={`${title}, colonne ${i + 1}`}
              className="rounded-md border border-line bg-white px-2 py-1 text-sm text-navy"
              value={role}
              onChange={(e) => onChange(roles.map((r, j) => (j === i ? e.target.value : r)))}
            >
              {Object.entries(labels).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="px-1 text-sm text-muted hover:text-danger"
              aria-label={`Retirer la colonne ${i + 1}`}
              onClick={() => onChange(roles.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </li>
        ))}
        <li>
          <Button variant="secondary" size="sm" onClick={() => onChange([...roles, 'ignore'])}>
            Ajouter une colonne
          </Button>
        </li>
      </ol>
    </div>
  );
}

// ─── Résultats de l'analyse ───

function Results({ analysis }: { analysis: HistoryAnalysisDto }) {
  const c = analysis.comparison;
  const notes = analysis.semesters.reduce((acc, s) => acc + s.students, 0);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Étudiants"
          value={analysis.students.length}
          hint={`${analysis.semesters.length} semestre(s), ${notes} relevés`}
          icon={<Users className="size-5" />}
        />
        <KpiCard
          label="Notes d’UE identiques"
          value={c ? percent(c.units) : '—'}
          hint={c ? `${c.units.equal} sur ${c.units.checked}` : 'Choisissez une règle de calcul'}
          icon={<GitCompare className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="Moyennes et décisions de semestre"
          value={c ? percent(c.semesters) : '—'}
          hint={
            c
              ? `${c.semesters.equal} sur ${c.semesters.checked} · décisions ${c.decisions.equal} sur ${c.decisions.checked}`
              : undefined
          }
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <KpiCard
          label="Anomalies du fichier"
          value={analysis.anomalies.length}
          hint={c ? `Années identiques : ${c.years.equal} sur ${c.years.checked}` : undefined}
          icon={<AlertTriangle className="size-5" />}
          tone={analysis.anomalies.length > 0 ? 'warning' : 'navy'}
        />
      </div>

      <Card
        title="Maquette déduite des notes"
        description="Codes lus dans les en-têtes ; poids des EC et coefficients des UE retrouvés à partir des notes du fichier. À confirmer avec le règlement des études."
      >
        <div className="space-y-6">
          {analysis.semesters.map((s) => (
            <SemesterTable key={s.sheet} semester={s} />
          ))}
        </div>
      </Card>

      <Card
        title="Anomalies du fichier"
        description="Cellules illisibles ou hors barème : l’étudiant concerné n’est pas recalculé pour ce semestre."
      >
        {analysis.anomalies.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-5" />} title="Aucune anomalie">
            Toutes les notes du fichier sont lisibles et dans le barème.
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Onglet</Th>
                <Th align="right">Ligne</Th>
                <Th>Matricule</Th>
                <Th>Colonne</Th>
                <Th>Valeur</Th>
                <Th>Problème</Th>
              </Tr>
            </THead>
            <tbody>
              {analysis.anomalies.map((a, i) => (
                <Tr key={i}>
                  <Td>{a.sheet}</Td>
                  <Td align="right">{a.row || '—'}</Td>
                  <Td className="font-medium text-navy">{a.matricule || '—'}</Td>
                  <Td>{a.column || '—'}</Td>
                  <Td>{a.value || '—'}</Td>
                  <Td>{a.message}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {c && (
        <Card
          title="Écarts entre le fichier et le recalcul d’EDUCORE"
          description={`Règle « ${c.ruleName} ». Un écart signale une erreur de saisie dans le fichier ou un paramètre de la règle à revoir.`}
        >
          {c.differences.length === 0 ? (
            <EmptyState icon={<CheckCircle2 className="size-5" />} title="Aucun écart">
              EDUCORE retrouve tous les résultats du fichier.
            </EmptyState>
          ) : (
            <Table>
              <THead>
                <Tr>
                  <Th>Onglet</Th>
                  <Th>Matricule</Th>
                  <Th>Résultat</Th>
                  <Th align="right">Fichier</Th>
                  <Th align="right">EDUCORE</Th>
                </Tr>
              </THead>
              <tbody>
                {c.differences.map((d, i) => (
                  <Tr key={i}>
                    <Td>{d.sheet}</Td>
                    <Td className="font-medium text-navy">{d.matricule}</Td>
                    <Td>{d.item}</Td>
                    <Td align="right">{d.file}</Td>
                    <Td align="right">{d.educore}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      <Card
        title="Étudiants de la promotion"
        description="Tous les étudiants du fichier, redoublants compris : ils comptent dans les statistiques de la promotion."
      >
        <Table>
          <THead>
            <Tr>
              <Th>Matricule</Th>
              <Th>Nom</Th>
              <Th>Prénom</Th>
              <Th>Semestres</Th>
            </Tr>
          </THead>
          <tbody>
            {analysis.students.map((s) => (
              <Tr key={s.matricule}>
                <Td className="font-medium text-navy">{s.matricule}</Td>
                <Td>{s.lastName}</Td>
                <Td>{s.firstName}</Td>
                <Td>
                  <Badge
                    tone={s.sheets.length === analysis.semesters.length ? 'success' : 'warning'}
                  >
                    {s.sheets.length} sur {analysis.semesters.length}
                  </Badge>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}

function SemesterTable({ semester: s }: { semester: HistorySemesterDto }) {
  const credits = s.units.reduce((acc, u) => acc + u.credits, 0);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-navy">
          {s.sheet} · année {s.year}, semestre {s.semester}
        </h3>
        <Badge tone="info">{credits} crédits</Badge>
        <Badge>{s.students} étudiants</Badge>
        {s.fitError !== null && (
          <Badge tone={s.fitError < 0.01 ? 'success' : 'warning'}>
            écart moyen {frNumber(s.fitError)}
          </Badge>
        )}
      </div>
      <Table>
        <THead>
          <Tr>
            <Th>UE</Th>
            <Th align="right">Crédits</Th>
            <Th align="right">Coefficient</Th>
            <Th>EC (poids)</Th>
          </Tr>
        </THead>
        <tbody>
          {s.units.map((u) => (
            <Tr key={u.code}>
              <Td className="font-medium text-navy">{u.code}</Td>
              <Td align="right">{u.credits}</Td>
              <Td align="right">{u.coefficient}</Td>
              <Td className="text-sm">
                {u.subjects.map((sub) => `${sub.code} (${frNumber(sub.coefficient)})`).join(' · ')}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

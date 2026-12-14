'use client';

import {
  HISTORY_TRAILER_ROLE_LABELS,
  HISTORY_UNIT_ROLE_LABELS,
  type GradingRuleDto,
  type HistoryAnalysisDto,
  type HistoryCounterDto,
  type HistoryImportMapping,
  type HistorySemesterDto,
  type HistoryTrailerRole,
  type HistoryUnitRole,
} from '@educore/validation';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  GitCompare,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { KpiCard } from '@/components/ui/kpi-card';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { apiFetch, apiForm } from '@/lib/api-client';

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
    </div>
  );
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

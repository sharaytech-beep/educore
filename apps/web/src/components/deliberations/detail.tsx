'use client';

import {
  DELIBERATION_DECISIONS,
  DELIBERATION_DECISION_LABELS,
  DELIBERATION_SESSION_LABELS,
  DELIBERATION_STATUSES,
  DELIBERATION_STATUS_LABELS,
  JURY_ROLES,
  JURY_ROLE_LABELS,
  type DeliberationDecision,
  type DeliberationDetail,
  type DeliberationResultChangeDto,
  type DeliberationResultDto,
  type DeliberationSheetDto,
  type JuryRole,
} from '@educore/validation';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  FileDown,
  FileSpreadsheet,
  FileText,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile, openPdf } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { CursusAttestations } from './attestations';
import { DeliberationStatusBadge } from './list';

const fr = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toFixed(2).replace('.', ',');

const DECISION_TONE: Record<
  DeliberationDecision,
  'neutral' | 'success' | 'info' | 'warning' | 'danger'
> = {
  pending: 'neutral',
  admitted: 'success',
  conditional: 'info',
  retake: 'warning',
  adjourned: 'danger',
  repeat: 'danger',
};

const UNIT_CELL: Record<string, string> = {
  validated: 'text-success',
  compensated: 'text-primary',
  capitalized: 'text-success italic',
  failed: 'text-danger',
  incomplete: 'text-muted',
};

/** Délibération : étapes, contrôle des notes, jury, tableau de délibération, décisions et documents. */
export function DeliberationView({ id }: { id: string }) {
  const toast = useToast();
  const router = useRouter();
  const { data: d, error, loading, reload } = useApi<DeliberationDetail>(`/deliberations/${id}`);
  const sheet = useApi<DeliberationSheetDto>(
    d && d.results > 0 ? `/deliberations/${id}/sheet` : null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [confirm, setConfirm] = useState<'validate' | 'publish' | 'delete' | null>(null);
  const [reopening, setReopening] = useState(false);
  const [editingJury, setEditingJury] = useState(false);
  const [deciding, setDeciding] = useState<DeliberationResultDto | null>(null);

  if (loading && !d) return <Loading />;
  if (error && !d) return <LoadError message={error.message} onRetry={reload} />;
  if (!d) return null;

  const refresh = () => {
    reload();
    sheet.reload();
  };

  async function act(key: string, path: string, success: string) {
    setBusy(key);
    setActionError(null);
    const result = await apiFetch<DeliberationDetail>(`/deliberations/${id}/${path}`, {
      method: 'POST',
    });
    setBusy(null);
    setConfirm(null);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    toast.success(success);
    refresh();
  }

  async function remove() {
    setBusy('delete');
    const result = await apiFetch(`/deliberations/${id}`, { method: 'DELETE' });
    setBusy(null);
    if (!result.ok) {
      setActionError(result.error);
      setConfirm(null);
      return;
    }
    toast.success('Délibération supprimée.');
    router.push('/deliberations');
  }

  async function pdf(key: string, path: string, method: 'GET' | 'POST' = 'GET', save = false) {
    setBusy(key);
    setActionError(null);
    const result = save ? await downloadFile(path, { method }) : await openPdf(path, { method });
    setBusy(null);
    if (!result.ok) setActionError(result.error);
  }

  async function minutes() {
    setBusy('minutes');
    setActionError(null);
    const issued = await apiFetch(`/deliberations/${id}/minutes`, { method: 'POST' });
    if (!issued.ok) {
      setBusy(null);
      setActionError(issued.error);
      return;
    }
    const result = await openPdf(`/deliberations/${id}/minutes/file`);
    setBusy(null);
    if (!result.ok) setActionError(result.error);
    reload();
  }

  const step = DELIBERATION_STATUSES.indexOf(d.status);
  const editable = d.can.edit && d.status === 'jury';

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold text-navy">
              {d.className} — {d.title}
            </p>
            <p className="text-sm text-muted">
              Année {d.academicYearName} · {d.periodLabel} ·{' '}
              {DELIBERATION_SESSION_LABELS[d.session]}
              {d.ruleVersion ? ` · règle de calcul version ${d.ruleVersion}` : ''}
            </p>
          </div>
          <DeliberationStatusBadge status={d.status} />
        </div>
        <ol className="grid grid-cols-3 gap-2 text-xs sm:grid-cols-5 lg:grid-cols-9">
          {DELIBERATION_STATUSES.map((s, i) => (
            <li
              key={s}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-2 py-1.5',
                i < step && 'bg-success/10 text-success',
                i === step && 'bg-primary text-white',
                i > step && 'bg-surface text-muted',
              )}
            >
              {i < step ? <Check className="size-3.5 shrink-0" /> : <span>{i + 1}.</span>}
              <span className="leading-tight">{DELIBERATION_STATUS_LABELS[s]}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          {d.can.back && (
            <Button
              variant="secondary"
              loading={busy === 'back'}
              onClick={() => void act('back', 'back', 'Étape précédente.')}
            >
              <ArrowLeft className="size-4" />
              Revenir à « {DELIBERATION_STATUS_LABELS[d.previous!]} »
            </Button>
          )}
          {d.can.advance && d.next && (
            <Button
              loading={busy === 'advance'}
              onClick={() => void act('advance', 'advance', 'Étape franchie.')}
            >
              Passer à « {DELIBERATION_STATUS_LABELS[d.next]} »
              <ArrowRight className="size-4" />
            </Button>
          )}
          {d.status === 'computed' && d.can.advance && (
            <Button
              variant="secondary"
              loading={busy === 'recompute'}
              onClick={() => void act('recompute', 'recompute', 'Résultats recalculés.')}
            >
              <RefreshCw className="size-4" />
              Recalculer
            </Button>
          )}
          {d.can.validate && (
            <Button onClick={() => setConfirm('validate')}>
              <BadgeCheck className="size-4" />
              Valider officiellement
            </Button>
          )}
          {d.can.publish && (
            <Button onClick={() => setConfirm('publish')}>
              <Megaphone className="size-4" />
              Publier les résultats
            </Button>
          )}
          {d.can.reopen && (
            <Button variant="secondary" onClick={() => setReopening(true)}>
              <RotateCcw className="size-4" />
              Rouvrir
            </Button>
          )}
          {d.can.advance && (d.status === 'entry' || d.status === 'verification') && (
            <Button variant="subtle" onClick={() => setConfirm('delete')}>
              <Trash2 className="size-4" />
              Supprimer
            </Button>
          )}
        </div>
        {actionError && <Alert tone="error">{actionError.message}</Alert>}
      </Card>

      {(d.status === 'entry' || d.status === 'verification') && <CheckPanel d={d} />}

      {d.stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Effectif" value={String(d.stats.headcount)} />
          <Stat label="Moyenne de la classe" value={fr(d.stats.average)} />
          <Stat label="Plus faible" value={fr(d.stats.min)} />
          <Stat label="Plus forte" value={fr(d.stats.max)} />
          <Stat
            label="Décisions"
            value={
              Object.entries(d.stats.decisions)
                .map(
                  ([k, v]) => `${DELIBERATION_DECISION_LABELS[k as DeliberationDecision]} : ${v}`,
                )
                .join(' · ') || '—'
            }
            small
          />
        </div>
      )}

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-semibold text-navy">
            <Users className="size-4" /> Jury
          </h3>
          {d.can.advance && step <= DELIBERATION_STATUSES.indexOf('jury') && (
            <Button size="sm" variant="secondary" onClick={() => setEditingJury(true)}>
              Modifier
            </Button>
          )}
        </div>
        <p className="text-sm text-muted">
          {d.meetingAt ? (
            <>
              Réunion le <DateDisplay value={d.meetingAt} withTime />
              {d.location ? ` — ${d.location}` : ''}
            </>
          ) : (
            'Date de réunion non fixée.'
          )}
        </p>
        {d.jury.length === 0 ? (
          <p className="text-sm text-muted">
            Aucun membre : le président du jury est requis avant la préparation des résultats.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2 text-sm">
            {d.jury.map((m, i) => (
              <li key={i} className="rounded-lg bg-surface px-3 py-1.5">
                <span className="font-medium text-navy">{m.name}</span>{' '}
                <span className="text-muted">({JURY_ROLE_LABELS[m.role]})</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {sheet.data && (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-navy">Tableau de délibération</h3>
              <p className="text-sm text-muted">
                Moyennes calculées par la règle de la formation. Vert : UE acquise ; bleu :
                compensée ; rouge : non acquise ; souligné : cas limite.
                {editable && ' Cliquez sur un étudiant pour saisir la décision du jury.'}
                {d.kind === 'year' &&
                  ' Les relevés de notes se délivrent depuis les délibérations de chaque semestre.'}
              </p>
            </div>
            {d.can.documents && (
              <div className="flex flex-wrap gap-2">
                {d.kind === 'period' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === 'bulletins'}
                    onClick={() =>
                      void pdf('bulletins', `/deliberations/${id}/bulletins`, 'POST', true)
                    }
                  >
                    <FileDown className="size-4" />
                    Relevés de la classe
                  </Button>
                )}
                {d.kind === 'year' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === 'promotion'}
                    title="Semestres de la promotion jusqu’à cette année, puis attestations et diplômes, au format de l’établissement"
                    onClick={() =>
                      void pdf('promotion', `/deliberations/${id}/promotion-export`, 'GET', true)
                    }
                  >
                    <FileSpreadsheet className="size-4" />
                    Classeur de la promotion
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === 'minutes'}
                  onClick={() => void minutes()}
                >
                  <FileText className="size-4" />
                  Procès-verbal
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === 'admitted'}
                  onClick={() => void pdf('admitted', `/deliberations/${id}/lists/admitted`)}
                >
                  Liste des admis
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === 'others'}
                  onClick={() => void pdf('others', `/deliberations/${id}/lists/others`)}
                >
                  Non admis
                </Button>
              </div>
            )}
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase text-muted">
                  <th className="py-2 pr-2 font-medium">Rang</th>
                  <th className="py-2 pr-3 font-medium">Étudiant</th>
                  {sheet.data.units.map((u) => (
                    <th
                      key={u.id}
                      className="px-2 py-2 text-right font-medium"
                      title={`${u.name} (${u.credits} crédits)`}
                    >
                      {u.code}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right font-medium">Moyenne</th>
                  <th className="px-2 py-2 text-right font-medium">Après jury</th>
                  <th className="px-2 py-2 text-right font-medium">Crédits</th>
                  <th className="px-2 py-2 font-medium">Proposition</th>
                  <th className="px-2 py-2 font-medium">Décision</th>
                  <th className="px-2 py-2 font-medium">Mention</th>
                  {d.can.documents && <th className="py-2 pl-2" />}
                </tr>
              </thead>
              <tbody>
                {sheet.data.results.map((r) => (
                  <tr
                    key={r.id}
                    className={cn(
                      'border-b border-line last:border-0',
                      editable && 'cursor-pointer hover:bg-surface',
                      r.borderline && 'bg-warning/5',
                    )}
                    onClick={editable ? () => setDeciding(r) : undefined}
                  >
                    <td className="py-2 pr-2 tabular-nums">{r.rank ?? '—'}</td>
                    <td className="py-2 pr-3">
                      <span className="font-medium text-navy">
                        {r.lastName.toUpperCase()} {r.firstName}
                      </span>{' '}
                      <span className="text-xs text-muted">{r.matricule}</span>
                      {r.borderline && (
                        <span className="ml-1">
                          <Badge tone="warning">Cas limite</Badge>
                        </span>
                      )}
                    </td>
                    {sheet.data!.units.map((u) => {
                      const cell = r.units[u.id];
                      return (
                        <td
                          key={u.id}
                          className={cn(
                            'px-2 py-2 text-right tabular-nums',
                            cell && UNIT_CELL[cell.status],
                            cell?.borderline && 'underline decoration-warning decoration-2',
                          )}
                        >
                          {fr(cell?.average)}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right font-semibold tabular-nums text-navy">
                      {fr(r.average)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {r.juryPoints
                        ? `${fr(r.finalAverage)} (+${fr(r.juryPoints)})`
                        : fr(r.finalAverage)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {r.creditsEarned}/{r.credits}
                    </td>
                    <td className="px-2 py-2 text-muted">
                      {DELIBERATION_DECISION_LABELS[r.proposedDecision]}
                    </td>
                    <td className="px-2 py-2">
                      <Badge tone={DECISION_TONE[r.decision]}>
                        {DELIBERATION_DECISION_LABELS[r.decision]}
                      </Badge>
                    </td>
                    <td className="px-2 py-2">{r.mention ?? '—'}</td>
                    {d.can.documents && (
                      <td className="py-2 pl-2 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          {d.kind === 'period' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busy === `b-${r.id}`}
                              onClick={() =>
                                void pdf(
                                  `b-${r.id}`,
                                  `/deliberation-results/${r.id}/documents/bulletin/file`,
                                )
                              }
                            >
                              Relevé
                            </Button>
                          )}
                          {d.kind === 'year' && r.decision === 'admitted' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busy === `a-${r.id}`}
                              onClick={() =>
                                void pdf(
                                  `a-${r.id}`,
                                  `/deliberation-results/${r.id}/documents/attestation/file`,
                                )
                              }
                            >
                              Attestation
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {d.kind === 'year' && d.can.documents && <CursusAttestations deliberationId={id} />}

      {d.transitions.length > 0 && (
        <Card className="space-y-2">
          <h3 className="font-semibold text-navy">Historique des étapes</h3>
          <ul className="space-y-1 text-sm">
            {[...d.transitions].reverse().map((t, i) => (
              <li key={i} className="text-muted">
                <DateDisplay value={t.at} withTime /> — {DELIBERATION_STATUS_LABELS[t.from]} →{' '}
                <span className="text-navy">{DELIBERATION_STATUS_LABELS[t.to]}</span>
                {t.byName ? ` par ${t.byName}` : ''}
                {t.reason ? ` — motif : ${t.reason}` : ''}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ConfirmDialog
        open={confirm === 'validate'}
        title="Validation officielle"
        message="Les résultats seront verrouillés : seule une réouverture exceptionnelle, motivée et tracée, permettra de les modifier."
        confirmLabel="Valider"
        loading={busy === 'validate'}
        onConfirm={() => void act('validate', 'validate', 'Délibération validée.')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'publish'}
        title="Publier les résultats"
        message="Les étudiants verront leur résultat et pourront télécharger leur relevé."
        confirmLabel="Publier"
        loading={busy === 'publish'}
        onConfirm={() => void act('publish', 'publish', 'Résultats publiés.')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Supprimer la délibération"
        message="La délibération sera supprimée. Les notes ne sont pas touchées."
        confirmLabel="Supprimer"
        danger
        loading={busy === 'delete'}
        onConfirm={() => void remove()}
        onClose={() => setConfirm(null)}
      />
      {reopening && (
        <ReopenDialog
          id={id}
          onClose={() => setReopening(false)}
          onDone={() => {
            setReopening(false);
            toast.success('Délibération rouverte : retour à la réunion du jury.');
            refresh();
          }}
        />
      )}
      {editingJury && (
        <JuryDialog
          d={d}
          onClose={() => setEditingJury(false)}
          onSaved={() => {
            setEditingJury(false);
            toast.success('Jury enregistré.');
            reload();
          }}
        />
      )}
      {deciding && sheet.data && (
        <DecisionDialog
          result={deciding}
          sheet={sheet.data}
          onClose={() => setDeciding(null)}
          onSaved={() => {
            setDeciding(null);
            toast.success('Décision enregistrée.');
            refresh();
          }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <Card>
      <p className="text-xs uppercase text-muted">{label}</p>
      <p
        className={cn('mt-1 font-semibold text-navy', small ? 'text-sm' : 'text-2xl tabular-nums')}
      >
        {value}
      </p>
    </Card>
  );
}

function CheckPanel({ d }: { d: DeliberationDetail }) {
  const c = d.check;
  return (
    <Card className="space-y-3">
      <h3 className="font-semibold text-navy">Contrôle des notes</h3>
      {c.missingRule && (
        <Alert tone="error">
          Aucune règle de calcul ne s’applique à cette formation (Académique → Règles de calcul).
        </Alert>
      )}
      {c.missingCurriculum && (
        <Alert tone="error">
          Aucun programme des cours pour cette classe : créez-le depuis Filières et classes, sur la
          carte de la filière.
        </Alert>
      )}
      {c.students === 0 && <Alert tone="warning">Aucun étudiant inscrit dans cette classe.</Alert>}
      {c.pendingAssessments.length > 0 && (
        <div>
          <p className="text-sm font-medium text-navy">
            {c.pendingAssessments.length} évaluation(s) à valider avant de clore la saisie :
          </p>
          <ul className="mt-1 list-inside list-disc text-sm text-muted">
            {c.pendingAssessments.map((p, i) => (
              <li key={i}>
                {p.target} — {p.title} ({p.status})
              </li>
            ))}
          </ul>
        </div>
      )}
      {c.withoutGrades.length > 0 && (
        <div>
          <p className="text-sm font-medium text-navy">Sans aucune note validée :</p>
          <p className="text-sm text-muted">{c.withoutGrades.join(' · ')}</p>
        </div>
      )}
      {c.ready && (
        <Alert tone="success">
          Toutes les évaluations sont validées : la saisie peut être close.
        </Alert>
      )}
    </Card>
  );
}

function ReopenDialog({
  id,
  onClose,
  onDone,
}: {
  id: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    const result = await apiFetch(`/deliberations/${id}/reopen`, {
      method: 'POST',
      body: { reason },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onDone();
  }
  return (
    <Dialog open onClose={onClose} title="Réouverture exceptionnelle">
      <div className="space-y-4">
        <Alert tone="warning">
          La délibération revient à la réunion du jury, les résultats sont déverrouillés et
          dépubliés, et les relevés, attestations et procès-verbal déjà émis sont révoqués.
        </Alert>
        <TextArea
          label="Motif *"
          value={reason}
          onChange={setReason}
          error={fieldError(error, 'reason')}
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="danger" loading={busy} onClick={() => void submit()}>
            Rouvrir
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function JuryDialog({
  d,
  onClose,
  onSaved,
}: {
  d: DeliberationDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [meetingAt, setMeetingAt] = useState(toLocalInput(d.meetingAt));
  const [location, setLocation] = useState(d.location ?? '');
  const [members, setMembers] = useState<{ name: string; role: JuryRole }[]>(
    d.jury.length > 0
      ? d.jury.map((m) => ({ name: m.name, role: m.role }))
      : [{ name: '', role: 'president' }],
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    const result = await apiFetch(`/deliberations/${d.id}/jury`, {
      method: 'PUT',
      body: {
        meetingAt: meetingAt ? new Date(meetingAt).toISOString() : null,
        location: location || null,
        members: members.filter((m) => m.name.trim()),
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }
  return (
    <Dialog open onClose={onClose} title="Jury de délibération" wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Date et heure de la réunion"
            type="datetime-local"
            value={meetingAt}
            onChange={(e) => setMeetingAt(e.target.value)}
            error={fieldError(error, 'meetingAt')}
          />
          <Field label="Lieu" value={location} onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium text-navy">Membres</p>
          {members.map((m, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <Field
                  label={`Membre ${i + 1}`}
                  value={m.name}
                  onChange={(e) =>
                    setMembers(
                      members.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  placeholder="Pr Aminata Ba"
                />
              </div>
              <div className="w-44">
                <SelectField
                  label="Qualité"
                  value={m.role}
                  onChange={(e) =>
                    setMembers(
                      members.map((x, j) =>
                        j === i ? { ...x, role: e.target.value as JuryRole } : x,
                      ),
                    )
                  }
                >
                  {JURY_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {JURY_ROLE_LABELS[r]}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button
                variant="subtle"
                aria-label="Retirer"
                onClick={() => setMembers(members.filter((_, j) => j !== i))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setMembers([...members, { name: '', role: 'member' }])}
          >
            <Plus className="size-4" />
            Ajouter un membre
          </Button>
        </div>
        {error && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function DecisionDialog({
  result,
  sheet,
  onClose,
  onSaved,
}: {
  result: DeliberationResultDto;
  sheet: DeliberationSheetDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const changes =
    useApi<DeliberationResultChangeDto[]>(`/deliberation-results/${result.id}/changes`).data ?? [];
  const [form, setForm] = useState({
    decision: result.decision,
    mention: result.mention ?? '',
    juryPoints: result.juryPoints ? String(result.juryPoints).replace('.', ',') : '',
    reason: '',
    appreciation: result.appreciation ?? '',
    observation: result.observation ?? '',
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    const res = await apiFetch(`/deliberation-results/${result.id}`, {
      method: 'PATCH',
      body: {
        decision: form.decision,
        ...(form.mention ? { mention: form.mention } : {}),
        juryPoints: form.juryPoints ? Number(form.juryPoints.replace(',', '.')) : null,
        reason: form.reason || null,
        appreciation: form.appreciation || null,
        observation: form.observation || null,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onSaved();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Décision du jury — ${result.lastName.toUpperCase()} ${result.firstName}`}
      wide
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Moyenne {fr(result.average)} · {result.creditsEarned}/{result.credits} crédits · rang{' '}
          {result.rank ?? '—'} · proposition :{' '}
          {DELIBERATION_DECISION_LABELS[result.proposedDecision]}
          {result.proposedMention ? ` (${result.proposedMention})` : ''}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField
            label="Décision *"
            value={form.decision}
            onChange={(e) => set({ decision: e.target.value as DeliberationDecision })}
          >
            {DELIBERATION_DECISIONS.filter((x) => x !== 'pending').map((x) => (
              <option key={x} value={x}>
                {DELIBERATION_DECISION_LABELS[x]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Mention"
            value={form.mention}
            onChange={(e) => set({ mention: e.target.value })}
            disabled={form.decision !== 'admitted'}
          >
            <option value="">Selon la moyenne</option>
            {sheet.mentions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </SelectField>
          <Field
            label="Points de jury"
            inputMode="decimal"
            value={form.juryPoints}
            onChange={(e) => set({ juryPoints: e.target.value })}
            error={fieldError(error, 'juryPoints')}
            hint="Ajoutés à la moyenne (5 au plus)."
          />
        </div>
        <TextArea
          label="Motif"
          value={form.reason}
          onChange={(v) => set({ reason: v })}
          rows={2}
          error={
            fieldError(error, 'reason') ??
            (error?.code === 'REASON_REQUIRED' ? error.message : undefined)
          }
          hint="Obligatoire si la décision s’écarte de la proposition ou si des points de jury sont accordés."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Appréciation"
            value={form.appreciation}
            onChange={(e) => set({ appreciation: e.target.value })}
          >
            <option value="">—</option>
            {sheet.appreciations.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </SelectField>
          <Field
            label="Observation (bulletin)"
            value={form.observation}
            onChange={(e) => set({ observation: e.target.value })}
          />
        </div>
        {changes.length > 0 && (
          <div className="rounded-lg bg-surface p-3 text-sm">
            <p className="font-medium text-navy">Historique</p>
            <ul className="mt-1 space-y-1 text-muted">
              {changes.map((c, i) => (
                <li key={i}>
                  <DateDisplay value={c.at} withTime /> —{' '}
                  {DELIBERATION_DECISION_LABELS[c.beforeDecision]} →{' '}
                  {DELIBERATION_DECISION_LABELS[c.afterDecision]}
                  {c.afterPoints ? ` (+${fr(c.afterPoints)})` : ''} — {c.reason}
                  {c.byName ? ` (${c.byName})` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && error.code !== 'REASON_REQUIRED' && !error.details && (
          <Alert tone="error">{error.message}</Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Enregistrer
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

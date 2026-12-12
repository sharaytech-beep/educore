'use client';

import {
  ADMISSION_LETTERS,
  ADMISSION_LETTER_LABELS,
  APPLICATION_DOCUMENT_STATUS_LABELS,
  APPLICATION_STATUS_LABELS,
  DECIDABLE_STATUSES,
  DECISIONS,
  DECISION_LABELS,
  SEX_LABELS,
  type AdmissionDecisionKind,
  type AdmissionLetter,
  type ApplicationDetail,
  type ApplicationStatus,
  type ReviewerOption,
} from '@educore/validation';
import {
  Check,
  CircleDollarSign,
  ExternalLink,
  FileText,
  GraduationCap,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useCan, useMe } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { ApplicationStatusBadge, fcfa, frDate, TextArea } from './shared';

type Reload = () => void;

/** Fiche d'instruction d'un dossier : identité, pièces, évaluations, décision, lettres, inscription. */
export function ApplicationDetailView({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<ApplicationDetail>(`/applications/${id}`);
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="space-y-6">
      <Summary app={data} reload={reload} />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Identity app={data} />
          <Documents app={data} reload={reload} />
          {data.reviews && <Reviews app={data} reload={reload} />}
        </div>
        <div className="space-y-6">
          <Decision app={data} reload={reload} />
          <History app={data} />
        </div>
      </div>
    </div>
  );
}

// ─── En-tête et actions ────────────────────────────────────────────────────────

function Summary({ app, reload }: { app: ApplicationDetail; reload: Reload }) {
  const canStatus = useCan('admissions.application.update_status');
  const canFee = useCan('admissions.fee.confirm');
  const canConvert = useCan('admissions.application.convert');
  const toast = useToast();
  const [dialog, setDialog] = useState<'status' | 'fee' | 'letter' | 'convert' | null>(null);
  const [busy, setBusy] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  async function convert() {
    setBusy(true);
    setConvertError(null);
    const result = await apiFetch(`/applications/${app.id}/convert`, { method: 'POST' });
    setBusy(false);
    if (!result.ok) return setConvertError(result.error.message);
    toast.success('Inscription lancée : l’étudiant est créé avec son matricule.');
    setDialog(null);
    reload();
  }

  return (
    <Card
      title={`${app.lastName.toUpperCase()} ${app.firstName}`}
      description={`Dossier ${app.number ?? '—'} · ${app.campaign.title}`}
      actions={
        <>
          {canStatus && (
            <Button
              variant="secondary"
              icon={<FileText className="size-4" />}
              onClick={() => setDialog('letter')}
            >
              Lettre (PDF)
            </Button>
          )}
          {canFee && app.status === 'pending_payment' && (
            <Button icon={<CircleDollarSign className="size-4" />} onClick={() => setDialog('fee')}>
              Confirmer les frais
            </Button>
          )}
          {canStatus && app.allowedTransitions.length > 0 && !app.convertedAt && (
            <Button
              variant="secondary"
              icon={<RefreshCw className="size-4" />}
              onClick={() => setDialog('status')}
            >
              Changer le statut
            </Button>
          )}
          {canConvert && app.status === 'accepted' && !app.convertedAt && (
            <Button icon={<UserPlus className="size-4" />} onClick={() => setDialog('convert')}>
              Inscrire l’étudiant
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 text-sm sm:grid-cols-4">
        <Info label="Statut">
          <div className="flex flex-wrap gap-1">
            <ApplicationStatusBadge status={app.status} />
            {app.convertedAt && <Badge tone="success">Inscrit le {frDate(app.convertedAt)}</Badge>}
          </div>
        </Info>
        <Info label="Formation demandée">
          {app.programName ?? '—'}
          {app.levelName && <span className="text-muted"> · {app.levelName}</span>}
        </Info>
        {app.campusName && <Info label="Campus souhaité">{app.campusName}</Info>}
        <Info label="Déposé le">{frDate(app.submittedAt)}</Info>
        <Info label="Frais de candidature">
          {app.feeAmount === '0'
            ? 'Gratuit'
            : `${fcfa(app.feeAmount)} · ${app.feePaid ? `payés (réf. ${app.feeReference ?? '—'})` : 'non payés'}`}
        </Info>
      </div>

      <Dialog open={dialog === 'status'} onClose={() => setDialog(null)} title="Changer le statut">
        {dialog === 'status' && (
          <StatusForm
            app={app}
            onDone={() => {
              setDialog(null);
              reload();
            }}
            onCancel={() => setDialog(null)}
          />
        )}
      </Dialog>
      <Dialog
        open={dialog === 'fee'}
        onClose={() => setDialog(null)}
        title="Confirmer le paiement des frais"
      >
        {dialog === 'fee' && (
          <FeeForm
            app={app}
            onDone={() => {
              setDialog(null);
              reload();
            }}
            onCancel={() => setDialog(null)}
          />
        )}
      </Dialog>
      <Dialog open={dialog === 'letter'} onClose={() => setDialog(null)} title="Générer une lettre">
        {dialog === 'letter' && <LetterForm app={app} onCancel={() => setDialog(null)} />}
      </Dialog>
      <ConfirmDialog
        open={dialog === 'convert'}
        title="Inscrire ce candidat ?"
        message={
          <>
            Le dossier sera clos et l’étudiant créé en <strong>{app.programName}</strong>
            {app.levelName ? ` (${app.levelName})` : ''}, avec son matricule et sa première
            inscription. Cette opération ne se fait qu’une fois.
          </>
        }
        confirmLabel="Inscrire"
        loading={busy}
        error={convertError && <Alert tone="error">{convertError}</Alert>}
        onConfirm={() => void convert()}
        onClose={() => setDialog(null)}
      />
    </Card>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-muted">{label}</p>
      <div className="font-medium text-navy">{children}</div>
    </div>
  );
}

function StatusForm({
  app,
  onDone,
  onCancel,
}: {
  app: ApplicationDetail;
  onDone: Reload;
  onCancel: Reload;
}) {
  const toast = useToast();
  const [status, setStatus] = useState<ApplicationStatus>(app.allowedTransitions[0]!);
  const [reason, setReason] = useState('');
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/applications/${app.id}/status`, {
      method: 'POST',
      body: { status, reason, visibleToApplicant: visible },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success('Statut mis à jour. Le candidat est prévenu par e-mail.');
    onDone();
  }

  return (
    <div className="space-y-4">
      <SelectField
        label="Nouveau statut"
        value={status}
        onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
      >
        {app.allowedTransitions.map((s) => (
          <option key={s} value={s}>
            {APPLICATION_STATUS_LABELS[s]}
          </option>
        ))}
      </SelectField>
      <TextArea
        label={status === 'incomplete' ? 'Ce qui manque au dossier *' : 'Motif'}
        value={reason}
        onChange={setReason}
        rows={3}
        error={fieldError(error, 'reason')}
      />
      {status !== 'incomplete' && (
        <CheckboxField
          label="Communiquer ce motif au candidat"
          checked={visible}
          onChange={setVisible}
        />
      )}
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
        <Button loading={busy} onClick={() => void submit()}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}

function FeeForm({
  app,
  onDone,
  onCancel,
}: {
  app: ApplicationDetail;
  onDone: Reload;
  onCancel: Reload;
}) {
  const toast = useToast();
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/applications/${app.id}/fee`, {
      method: 'POST',
      body: { reference },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success('Paiement enregistré : le dossier passe à l’étude.');
    onDone();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-navy">
        Montant attendu : <strong>{fcfa(app.feeAmount)}</strong>. Indiquez la référence du reçu ou
        de la transaction (Wave, Orange Money, caisse…).
      </p>
      <Field
        label="Référence du paiement *"
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        error={fieldError(error, 'reference')}
      />
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
        <Button loading={busy} onClick={() => void submit()}>
          Confirmer le paiement
        </Button>
      </div>
    </div>
  );
}

function LetterForm({ app, onCancel }: { app: ApplicationDetail; onCancel: Reload }) {
  const toast = useToast();
  const available = ADMISSION_LETTERS.filter(
    (k) =>
      (k !== 'admission' || app.status === 'accepted') &&
      (k !== 'refusal' || app.status === 'refused') &&
      (k !== 'acknowledgement' || app.submittedAt),
  );
  const [kind, setKind] = useState<AdmissionLetter>(available[0] ?? 'convocation');
  const [form, setForm] = useState({ date: '', time: '', place: '', note: '' });
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    const result = await downloadFile(`/applications/${app.id}/letters/${kind}`, {
      method: 'POST',
      body: {
        date: form.date || null,
        time: form.time || null,
        place: form.place || null,
        note: form.note || null,
      },
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    onCancel();
  }

  return (
    <div className="space-y-4">
      <SelectField
        label="Document"
        value={kind}
        onChange={(e) => setKind(e.target.value as AdmissionLetter)}
      >
        {available.map((k) => (
          <option key={k} value={k}>
            {ADMISSION_LETTER_LABELS[k]}
          </option>
        ))}
      </SelectField>
      {kind === 'convocation' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Date"
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <Field
            label="Heure"
            type="time"
            value={form.time}
            onChange={(e) => setForm({ ...form, time: e.target.value })}
          />
          <div className="sm:col-span-2">
            <Field
              label="Lieu"
              value={form.place}
              onChange={(e) => setForm({ ...form, place: e.target.value })}
            />
          </div>
        </div>
      )}
      <TextArea
        label="Message complémentaire"
        value={form.note}
        onChange={(v) => setForm({ ...form, note: v })}
        rows={3}
      />
      <p className="text-xs text-muted">
        Les lettres signées reprennent le signataire principal et la signature déclarés dans les
        paramètres de l’établissement.
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
        <Button loading={busy} onClick={() => void generate()}>
          Télécharger le PDF
        </Button>
      </div>
    </div>
  );
}

// ─── Identité et parcours ──────────────────────────────────────────────────────

function Identity({ app }: { app: ApplicationDetail }) {
  const rows: [string, ReactNode][] = [
    [
      'Date et lieu de naissance',
      `${frDate(app.birthDate)}${app.birthPlace ? ` à ${app.birthPlace}` : ''}`,
    ],
    ['Sexe', app.sex ? SEX_LABELS[app.sex] : '—'],
    ['Nationalité', app.nationality ?? '—'],
    ['Téléphone', app.phone ?? '—'],
    ['E-mail', app.email],
    ['Adresse', app.address ?? '—'],
    [
      'Dernier diplôme',
      [app.lastDiploma, app.diplomaSeries, app.diplomaYear].filter(Boolean).join(' · ') || '—',
    ],
    [
      'Moyenne au diplôme',
      app.diplomaAverage === null ? '—' : String(app.diplomaAverage).replace('.', ','),
    ],
    ['Établissement précédent', app.previousSchool ?? '—'],
  ];
  return (
    <Card title="Identité et parcours">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium text-navy">{value}</dd>
          </div>
        ))}
      </dl>
      {app.motivation && (
        <div className="mt-4">
          <p className="text-sm text-muted">Lettre de motivation</p>
          <p className="mt-1 rounded-lg bg-surface p-3 text-sm whitespace-pre-line text-navy">
            {app.motivation}
          </p>
        </div>
      )}
    </Card>
  );
}

// ─── Pièces ────────────────────────────────────────────────────────────────────

function Documents({ app, reload }: { app: ApplicationDetail; reload: Reload }) {
  const canReview = useCan('admissions.application.update_status');
  const toast = useToast();
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  async function review(documentId: string, status: 'accepted' | 'rejected', note?: string) {
    setBusy(true);
    const result = await apiFetch(`/applications/${app.id}/documents/${documentId}/review`, {
      method: 'POST',
      body: { status, comment: note ?? null },
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    setRejecting(null);
    setComment('');
    reload();
  }

  const missing = app.requiredDocuments.filter(
    (r) => !app.documents.some((d) => d.requiredDocumentId === r.id),
  );

  return (
    <Card title="Pièces justificatives">
      <ul className="divide-y divide-line">
        {app.documents.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-medium text-navy">{d.label}</p>
              <p className="text-xs text-muted">
                {d.fileName} · {(d.sizeBytes / 1024).toFixed(0)} Ko · déposée le{' '}
                {frDate(d.createdAt)}
              </p>
              {d.comment && <p className="text-xs text-danger">{d.comment}</p>}
            </div>
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  d.status === 'accepted'
                    ? 'success'
                    : d.status === 'rejected'
                      ? 'danger'
                      : 'warning'
                }
              >
                {APPLICATION_DOCUMENT_STATUS_LABELS[d.status]}
              </Badge>
              <a
                href={`/api/v1/applications/${app.id}/documents/${d.id}/file`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                Ouvrir <ExternalLink className="size-3.5" />
              </a>
              {canReview && d.status !== 'accepted' && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Check className="size-4" />}
                  disabled={busy}
                  onClick={() => void review(d.id, 'accepted')}
                >
                  Conforme
                </Button>
              )}
              {canReview && d.status !== 'rejected' && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<X className="size-4" />}
                  disabled={busy}
                  onClick={() => setRejecting(d.id)}
                >
                  À remplacer
                </Button>
              )}
            </div>
          </li>
        ))}
        {missing.map((r) => (
          <li key={r.id} className="flex items-center justify-between py-3 text-sm">
            <span className="text-muted">{r.label}</span>
            <Badge tone={r.isRequired ? 'danger' : 'neutral'}>
              {r.isRequired ? 'Manquante' : 'Non fournie'}
            </Badge>
          </li>
        ))}
      </ul>
      <Dialog
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Pièce à remplacer"
      >
        <div className="space-y-4">
          <TextArea label="Message au candidat *" value={comment} onChange={setComment} rows={3} />
          <p className="text-xs text-muted">
            Pour que le candidat puisse déposer une nouvelle pièce, passez aussi le dossier au
            statut « Dossier incomplet ».
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejecting(null)}>
              Annuler
            </Button>
            <Button
              loading={busy}
              disabled={!comment.trim()}
              onClick={() => rejecting && void review(rejecting, 'rejected', comment)}
            >
              Enregistrer
            </Button>
          </div>
        </div>
      </Dialog>
    </Card>
  );
}

// ─── Évaluations ───────────────────────────────────────────────────────────────

function Reviews({ app, reload }: { app: ApplicationDetail; reload: Reload }) {
  const me = useMe().user.id;
  const canAssign = useCan('admissions.application.update_status');
  const [assigning, setAssigning] = useState(false);
  const reviews = app.reviews ?? [];
  const mine = reviews.find((r) => r.reviewerUserId === me);

  return (
    <Card
      title="Évaluation de la commission"
      description="Confidentielle : jamais visible du candidat."
      actions={
        canAssign && (
          <Button variant="secondary" size="sm" onClick={() => setAssigning(true)}>
            Affecter des évaluateurs
          </Button>
        )
      }
    >
      {reviews.length === 0 ? (
        <p className="text-sm text-muted">Aucun évaluateur affecté.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-navy">{r.reviewerName}</p>
                {r.submittedAt ? (
                  <Badge tone="success">Rendue le {frDate(r.submittedAt)}</Badge>
                ) : (
                  <Badge tone="warning">En attente</Badge>
                )}
              </div>
              {r.submittedAt && (
                <div className="mt-2 space-y-1 text-navy">
                  {app.campaignCriteria.length > 0 && (
                    <p>
                      {app.campaignCriteria
                        .map((c) => `${c.label} : ${r.scores[c.key] ?? '—'}/${c.max}`)
                        .join(' · ')}
                      {r.total !== null && <strong> · Total {r.total}</strong>}
                    </p>
                  )}
                  {r.recommendation && <p>Avis : {DECISION_LABELS[r.recommendation]}</p>}
                  {r.comment && <p className="text-muted">{r.comment}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {mine && !mine.submittedAt && <MyReview app={app} reload={reload} />}
      <Dialog open={assigning} onClose={() => setAssigning(false)} title="Évaluateurs du dossier">
        {assigning && (
          <AssignForm
            app={app}
            onDone={() => {
              setAssigning(false);
              reload();
            }}
            onCancel={() => setAssigning(false)}
          />
        )}
      </Dialog>
    </Card>
  );
}

function AssignForm({
  app,
  onDone,
  onCancel,
}: {
  app: ApplicationDetail;
  onDone: Reload;
  onCancel: Reload;
}) {
  const toast = useToast();
  const options = useApi<ReviewerOption[]>('/applications/reviewer-options');
  const [selected, setSelected] = useState<string[]>(
    (app.reviews ?? []).map((r) => r.reviewerUserId),
  );
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const result = await apiFetch(`/applications/${app.id}/reviewers`, {
      method: 'PUT',
      body: { userIds: selected },
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('Évaluateurs enregistrés.');
    onDone();
  }

  return (
    <div className="space-y-4">
      {options.loading && !options.data ? (
        <Loading />
      ) : (
        <div className="space-y-2">
          {options.data?.map((o) => (
            <CheckboxField
              key={o.id}
              label={o.name}
              checked={selected.includes(o.id)}
              onChange={(on) =>
                setSelected((s) => (on ? [...s, o.id] : s.filter((x) => x !== o.id)))
              }
            />
          ))}
          <p className="text-xs text-muted">
            Seules les personnes ayant le droit d’évaluer les dossiers sont proposées. Une
            évaluation déjà rendue est conservée.
          </p>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Annuler
        </Button>
        <Button loading={busy} onClick={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}

function MyReview({ app, reload }: { app: ApplicationDetail; reload: Reload }) {
  const toast = useToast();
  const me = useMe().user.id;
  const mine = app.reviews!.find((r) => r.reviewerUserId === me)!;
  const [scores, setScores] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(mine.scores).map(([k, v]) => [k, String(v)])),
  );
  const [recommendation, setRecommendation] = useState<AdmissionDecisionKind | ''>(
    mine.recommendation ?? '',
  );
  const [comment, setComment] = useState(mine.comment ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function save(submit: boolean) {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/applications/${app.id}/my-review`, {
      method: 'PUT',
      body: {
        scores: Object.fromEntries(
          Object.entries(scores)
            .filter(([, v]) => v !== '')
            .map(([k, v]) => [k, Number(v.replace(',', '.'))]),
        ),
        recommendation: recommendation || null,
        comment,
        submit,
      },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success(submit ? 'Évaluation rendue.' : 'Brouillon enregistré.');
    reload();
  }

  return (
    <div className="mt-4 space-y-3 rounded-lg bg-primary-light/60 p-4">
      <p className="text-sm font-semibold text-navy">Mon évaluation</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {app.campaignCriteria.map((c) => (
          <Field
            key={c.key}
            label={`${c.label} (sur ${c.max})`}
            inputMode="decimal"
            value={scores[c.key] ?? ''}
            onChange={(e) => setScores({ ...scores, [c.key]: e.target.value })}
            error={fieldError(error, `scores.${c.key}`)}
          />
        ))}
        <SelectField
          label="Avis"
          value={recommendation}
          onChange={(e) => setRecommendation(e.target.value as AdmissionDecisionKind | '')}
          error={fieldError(error, 'recommendation')}
        >
          <option value="">—</option>
          {DECISIONS.map((d) => (
            <option key={d} value={d}>
              {DECISION_LABELS[d]}
            </option>
          ))}
        </SelectField>
      </div>
      <TextArea label="Commentaire" value={comment} onChange={setComment} rows={3} />
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" loading={busy} onClick={() => void save(false)}>
          Enregistrer le brouillon
        </Button>
        <Button loading={busy} onClick={() => void save(true)}>
          Rendre l’évaluation
        </Button>
      </div>
    </div>
  );
}

// ─── Décision ──────────────────────────────────────────────────────────────────

function Decision({ app, reload }: { app: ApplicationDetail; reload: Reload }) {
  const canPropose = useCan('admissions.application.update_status');
  const canValidate = useCan('admissions.decision.validate');
  const toast = useToast();
  const pending = app.decisions.find((d) => !d.superseded && !d.validatedAt);
  const [decision, setDecision] = useState<AdmissionDecisionKind>('accepted');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const decidable = DECIDABLE_STATUSES.includes(app.status);

  async function call(path: string, body: unknown, message: string) {
    setBusy(true);
    setError(null);
    const result = await apiFetch(`/applications/${app.id}/${path}`, { method: 'POST', body });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success(message);
    setReason('');
    reload();
  }

  return (
    <Card
      title="Décision"
      description="Proposée par la scolarité ou la commission, validée par une personne habilitée."
    >
      {pending ? (
        <div className="space-y-3 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
          <p className="text-navy">
            Proposition : <strong>{DECISION_LABELS[pending.decision]}</strong>
            {pending.proposedByName && <> par {pending.proposedByName}</>}, le{' '}
            {frDate(pending.proposedAt)}
          </p>
          {pending.reason && <p className="text-muted">{pending.reason}</p>}
          {canValidate && (
            <>
              <TextArea
                label="Motif (obligatoire pour écarter)"
                value={reason}
                onChange={setReason}
                rows={2}
                error={fieldError(error, 'reason')}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  loading={busy}
                  onClick={() =>
                    void call(
                      'decision/validate',
                      { approve: false, reason },
                      'Proposition écartée.',
                    )
                  }
                >
                  Écarter
                </Button>
                <Button
                  icon={<GraduationCap className="size-4" />}
                  loading={busy}
                  onClick={() =>
                    void call(
                      'decision/validate',
                      { approve: true, reason },
                      'Décision validée. Le candidat est prévenu.',
                    )
                  }
                >
                  Valider la décision
                </Button>
              </div>
            </>
          )}
        </div>
      ) : canPropose && decidable ? (
        <div className="space-y-3">
          <SelectField
            label="Décision proposée"
            value={decision}
            onChange={(e) => setDecision(e.target.value as AdmissionDecisionKind)}
          >
            {DECISIONS.map((d) => (
              <option key={d} value={d}>
                {DECISION_LABELS[d]}
              </option>
            ))}
          </SelectField>
          <TextArea label="Motif" value={reason} onChange={setReason} rows={2} />
          <div className="flex justify-end">
            <Button
              loading={busy}
              onClick={() =>
                void call(
                  'decision',
                  { decision, reason },
                  'Décision proposée : elle attend la validation.',
                )
              }
            >
              Proposer
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">
          {decidable
            ? 'Aucune décision en attente.'
            : `Pas de décision possible pour un dossier « ${APPLICATION_STATUS_LABELS[app.status]} ».`}
        </p>
      )}
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      {app.decisions.filter((d) => d !== pending).length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-line pt-3 text-xs text-muted">
          {app.decisions
            .filter((d) => d !== pending)
            .map((d) => (
              <li key={d.id}>
                {DECISION_LABELS[d.decision]} proposée le {frDate(d.proposedAt)}
                {d.validatedAt
                  ? ` · validée par ${d.validatedByName ?? '—'} le ${frDate(d.validatedAt)}`
                  : d.superseded
                    ? ' · écartée ou remplacée'
                    : ''}
              </li>
            ))}
        </ul>
      )}
      {app.studentId && (
        <p className="mt-3 text-sm">
          <Link href={`/etudiants/${app.studentId}`} className="text-primary hover:underline">
            Voir la fiche de l’étudiant
          </Link>
        </p>
      )}
    </Card>
  );
}

// ─── Historique ────────────────────────────────────────────────────────────────

function History({ app }: { app: ApplicationDetail }) {
  return (
    <Card title="Historique">
      <ol className="space-y-3 border-l border-line pl-4 text-sm">
        {[...app.history].reverse().map((h) => (
          <li key={h.id} className="relative">
            <span
              className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-primary"
              aria-hidden
            />
            <p className="font-medium text-navy">{APPLICATION_STATUS_LABELS[h.toStatus]}</p>
            <p className="text-xs text-muted">
              {frDate(h.createdAt)}
              {h.actorName && ` · ${h.actorName}`}
              {!h.visibleToApplicant && ' · note interne'}
            </p>
            {h.reason && <p className="text-muted">{h.reason}</p>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

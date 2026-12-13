'use client';

import {
  APPLICATION_DOCUMENT_STATUS_LABELS,
  APPLICATION_STATUS_LABELS,
  DOCUMENT_FORMAT_LABELS,
  SEXES,
  SEX_LABELS,
  type ApplicantApplicationDto,
  type MeResponse,
  type PublicAdmissionsDto,
  type PublicCampaignDto,
  type RequiredDocumentDto,
} from '@educore/validation';
import { ArrowLeft, CheckCircle2, FileDown, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { ApplicationStatusBadge, fcfa, frDate, TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FormStepper } from '@/components/ui/form-stepper';
import { SelectField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, apiUpload, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';

const STEPS = ['Formation', 'Identité', 'Parcours', 'Pièces', 'Récapitulatif'] as const;

type Form = Record<
  | 'programId'
  | 'campusId'
  | 'firstName'
  | 'lastName'
  | 'birthDate'
  | 'birthPlace'
  | 'sex'
  | 'nationality'
  | 'address'
  | 'phone'
  | 'email'
  | 'lastDiploma'
  | 'diplomaYear'
  | 'previousSchool'
  | 'diplomaSeries'
  | 'diplomaAverage'
  | 'motivation',
  string
>;

const toForm = (a: ApplicantApplicationDto): Form => ({
  programId: a.programId ?? '',
  campusId: a.campusId ?? '',
  firstName: a.firstName,
  lastName: a.lastName,
  birthDate: a.birthDate ?? '',
  birthPlace: a.birthPlace ?? '',
  sex: a.sex ?? '',
  nationality: a.nationality ?? '',
  address: a.address ?? '',
  phone: a.phone ?? '',
  email: a.email,
  lastDiploma: a.lastDiploma ?? '',
  diplomaYear: a.diplomaYear === null ? '' : String(a.diplomaYear),
  previousSchool: a.previousSchool ?? '',
  diplomaSeries: a.diplomaSeries ?? '',
  diplomaAverage: a.diplomaAverage === null ? '' : String(a.diplomaAverage).replace('.', ','),
  motivation: a.motivation ?? '',
});

/** Champs envoyés à chaque étape (enregistrement partiel du brouillon). */
const STEP_FIELDS: (keyof Form)[][] = [
  ['programId', 'campusId'],
  [
    'firstName',
    'lastName',
    'birthDate',
    'birthPlace',
    'sex',
    'nationality',
    'address',
    'phone',
    'email',
  ],
  ['lastDiploma', 'diplomaYear', 'diplomaSeries', 'previousSchool', 'diplomaAverage', 'motivation'],
];

function payload(form: Form, fields: (keyof Form)[]) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = form[f].trim();
    if (f === 'diplomaYear') out[f] = v === '' ? null : Number(v);
    else if (f === 'diplomaAverage') out[f] = v === '' ? null : Number(v.replace(',', '.'));
    else if (['programId', 'campusId', 'birthDate', 'sex'].includes(f))
      out[f] = v === '' ? null : v;
    else out[f] = v;
  }
  return out;
}

export function ApplicationWizard({
  slug,
  id,
  me,
  campaigns,
  campuses,
  onBack,
}: {
  slug: string;
  id: string;
  me: MeResponse;
  campaigns: PublicCampaignDto[];
  campuses: PublicAdmissionsDto['campuses'];
  onBack: () => void;
}) {
  const base = `/public/admissions/${slug}/applications/${id}`;
  const { data, error, loading, reload } = useApi<ApplicantApplicationDto>(base);
  const back = (
    <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={onBack}>
      Mes dossiers
    </Button>
  );
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="space-y-4">
      {back}
      {data.canEdit ? (
        <Editor
          key={data.id}
          base={base}
          app={data}
          me={me}
          campaigns={campaigns}
          campuses={campuses}
          reload={reload}
        />
      ) : (
        <Follow base={base} app={data} reload={reload} />
      )}
    </div>
  );
}

// ─── Saisie du dossier ─────────────────────────────────────────────────────────

function Editor({
  base,
  app,
  me,
  campaigns,
  campuses,
  reload,
}: {
  base: string;
  app: ApplicantApplicationDto;
  me: MeResponse;
  campaigns: PublicCampaignDto[];
  campuses: PublicAdmissionsDto['campuses'];
  reload: () => void;
}) {
  const toast = useToast();
  const [step, setStep] = useState(app.status === 'incomplete' ? 3 : 0);
  const [form, setForm] = useState<Form>(() => toForm(app));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [consent, setConsent] = useState(!!app.consentedAt);
  const campaign = campaigns.find((c) => c.id === app.campaign.id);
  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function saveStep(next: number) {
    const fields = STEP_FIELDS[step];
    if (!fields) return setStep(next);
    setBusy(true);
    setError(null);
    const result = await apiFetch<ApplicantApplicationDto>(base, {
      method: 'PATCH',
      body: payload(form, fields),
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    reload();
    setStep(next);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    // Consentement enregistré avec le dossier (horodaté par le serveur), puis dépôt.
    if (consent !== !!app.consentedAt) {
      const saved = await apiFetch<ApplicantApplicationDto>(base, {
        method: 'PATCH',
        body: { consent },
      });
      if (!saved.ok) {
        setBusy(false);
        return setError(saved.error);
      }
    }
    const result = await apiFetch<ApplicantApplicationDto>(`${base}/submit`, { method: 'POST' });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    toast.success('Votre dossier est déposé. Un e-mail de confirmation vous a été envoyé.');
    reload();
  }

  const e = (f: string) => fieldError(error, f);

  return (
    <Card
      title={app.campaign.title}
      description={`Dossier ${app.number ?? 'en brouillon'}${
        app.campaign.closesOn ? ` · à déposer avant le ${frDate(app.campaign.closesOn)}` : ''
      }`}
    >
      {app.status === 'incomplete' && (
        <div className="mb-4">
          <Alert tone="warning">
            L’établissement a demandé de compléter votre dossier :{' '}
            {app.history.filter((h) => h.toStatus === 'incomplete').at(-1)?.reason ??
              'voir les pièces signalées.'}
          </Alert>
        </div>
      )}
      <FormStepper steps={STEPS} current={step} onSelect={(i) => void saveStep(i)} free />

      {step === 0 && (
        <div className="space-y-4">
          {app.status === 'incomplete' || !campaign ? (
            <p className="text-sm text-navy">
              Formation demandée : <strong>{app.programName ?? '—'}</strong>
            </p>
          ) : (
            <div className="grid gap-3">
              {campaign.programs.map((p) => (
                <label
                  key={p.id}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 ${form.programId === p.id ? 'border-primary bg-primary-light/50' : 'border-line'}`}
                >
                  <input
                    type="radio"
                    name="program"
                    className="accent-primary"
                    checked={form.programId === p.id}
                    onChange={() => set('programId')(p.id)}
                  />
                  <span>
                    <span className="block font-medium text-navy">{p.name}</span>
                    {p.levelName && (
                      <span className="text-sm text-muted">Entrée en {p.levelName}</span>
                    )}
                  </span>
                </label>
              ))}
              {e('programId') && <p className="text-sm text-danger">{e('programId')}</p>}
            </div>
          )}
          {campuses.length > 1 && (
            <SelectField
              label="Campus *"
              value={form.campusId}
              onChange={(ev) => set('campusId')(ev.target.value)}
              error={e('campusId')}
            >
              <option value="">Sélectionnez votre campus</option>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.city ? ` — ${c.city}` : ''}
                </option>
              ))}
            </SelectField>
          )}
          {app.campaign.applicationFee !== '0' && (
            <p className="text-sm text-muted">
              Frais de candidature : {fcfa(app.campaign.applicationFee)}, à régler après le dépôt
              selon les indications de l’établissement.
            </p>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Prénom(s) *"
            value={form.firstName}
            onChange={(ev) => set('firstName')(ev.target.value)}
            error={e('firstName')}
          />
          <Field
            label="Nom *"
            value={form.lastName}
            onChange={(ev) => set('lastName')(ev.target.value)}
            error={e('lastName')}
          />
          <Field
            label="Date de naissance *"
            type="date"
            value={form.birthDate}
            onChange={(ev) => set('birthDate')(ev.target.value)}
            error={e('birthDate')}
          />
          <Field
            label="Lieu de naissance *"
            value={form.birthPlace}
            onChange={(ev) => set('birthPlace')(ev.target.value)}
            error={e('birthPlace')}
          />
          <SelectField
            label="Sexe *"
            value={form.sex}
            onChange={(ev) => set('sex')(ev.target.value)}
            error={e('sex')}
          >
            <option value="">—</option>
            {SEXES.map((s) => (
              <option key={s} value={s}>
                {SEX_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <Field
            label="Nationalité *"
            value={form.nationality}
            onChange={(ev) => set('nationality')(ev.target.value)}
            error={e('nationality')}
          />
          <Field
            label="Téléphone *"
            type="tel"
            value={form.phone}
            onChange={(ev) => set('phone')(ev.target.value)}
            error={e('phone')}
            placeholder="+221 77 000 00 00"
          />
          <Field
            label="Adresse e-mail *"
            type="email"
            value={form.email}
            onChange={(ev) => set('email')(ev.target.value)}
            error={e('email')}
          />
          <div className="sm:col-span-2">
            <Field
              label="Adresse"
              value={form.address}
              onChange={(ev) => set('address')(ev.target.value)}
              error={e('address')}
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Dernier diplôme obtenu *"
            value={form.lastDiploma}
            onChange={(ev) => set('lastDiploma')(ev.target.value)}
            error={e('lastDiploma')}
            placeholder="Baccalauréat"
          />
          <Field
            label="Série ou spécialité"
            value={form.diplomaSeries}
            onChange={(ev) => set('diplomaSeries')(ev.target.value)}
            error={e('diplomaSeries')}
            placeholder="S2"
          />
          <Field
            label="Année d’obtention *"
            inputMode="numeric"
            value={form.diplomaYear}
            onChange={(ev) => set('diplomaYear')(ev.target.value)}
            error={e('diplomaYear')}
          />
          <Field
            label="Moyenne obtenue"
            inputMode="decimal"
            value={form.diplomaAverage}
            onChange={(ev) => set('diplomaAverage')(ev.target.value)}
            error={e('diplomaAverage')}
          />
          <div className="sm:col-span-2">
            <Field
              label="Établissement précédent *"
              value={form.previousSchool}
              onChange={(ev) => set('previousSchool')(ev.target.value)}
              error={e('previousSchool')}
            />
          </div>
          <div className="sm:col-span-2">
            <TextArea
              label="Lettre de motivation"
              value={form.motivation}
              onChange={set('motivation')}
              rows={6}
              error={e('motivation')}
            />
          </div>
        </div>
      )}

      {step === 3 && <DocumentsStep base={base} app={app} reload={reload} />}

      {step === 4 && (
        <>
          <Recap app={app} me={me} />
          <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm text-navy">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-primary"
              checked={consent}
              onChange={(ev) => setConsent(ev.target.checked)}
            />
            <span>
              Oui, j’accepte la politique de confidentialité ainsi que les conditions générales afin
              de soumettre ma candidature. *
            </span>
          </label>
          {e('consent') && <p className="mt-1 text-sm text-danger">{e('consent')}</p>}
        </>
      )}

      {error && !error.details && (
        <div className="mt-4">
          <Alert tone="error">{error.message}</Alert>
        </div>
      )}
      {error?.details && step < 3 && (
        <div className="mt-4">
          <Alert tone="error">Corrigez les champs signalés.</Alert>
        </div>
      )}

      <div className="mt-6 flex justify-between gap-2">
        <Button
          variant="secondary"
          disabled={step === 0 || busy}
          onClick={() => void saveStep(step - 1)}
        >
          Précédent
        </Button>
        {step < STEPS.length - 1 ? (
          <Button loading={busy} onClick={() => void saveStep(step + 1)}>
            Enregistrer et continuer
          </Button>
        ) : (
          <Button
            loading={busy}
            disabled={!consent}
            icon={<CheckCircle2 className="size-4" />}
            onClick={() => void submit()}
          >
            {app.status === 'incomplete' ? 'Renvoyer mon dossier' : 'Déposer mon dossier'}
          </Button>
        )}
      </div>
    </Card>
  );
}

function DocumentsStep({
  base,
  app,
  reload,
}: {
  base: string;
  app: ApplicantApplicationDto;
  reload: () => void;
}) {
  if (!app.programId) {
    return (
      <p className="text-sm text-muted">
        Choisissez d’abord une formation : les pièces demandées en dépendent.
      </p>
    );
  }
  if (app.requiredDocuments.length === 0) {
    return <p className="text-sm text-muted">Aucune pièce n’est demandée pour cette formation.</p>;
  }
  return (
    <ul className="space-y-3">
      {app.requiredDocuments.map((r) => (
        <DocumentRow key={r.id} base={base} required={r} app={app} reload={reload} />
      ))}
    </ul>
  );
}

function DocumentRow({
  base,
  required,
  app,
  reload,
}: {
  base: string;
  required: RequiredDocumentDto;
  app: ApplicantApplicationDto;
  reload: () => void;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const doc = app.documents.find((d) => d.requiredDocumentId === required.id);
  const accept = required.acceptedFormats
    .map((f) => (f === 'pdf' ? 'application/pdf' : `image/${f}`))
    .join(',');

  async function upload(file: File) {
    setBusy(true);
    const result = await apiUpload(`${base}/documents/${required.id}`, file);
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('Pièce enregistrée.');
    reload();
  }

  async function remove() {
    if (!doc) return;
    setBusy(true);
    const result = await apiFetch(`${base}/documents/${doc.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    reload();
  }

  return (
    <li className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium text-navy">
            {required.label}{' '}
            {required.isRequired ? (
              <span className="text-danger">*</span>
            ) : (
              <span className="text-sm text-muted">(facultative)</span>
            )}
          </p>
          {required.description && <p className="text-sm text-muted">{required.description}</p>}
          <p className="text-xs text-muted">
            {required.acceptedFormats.map((f) => DOCUMENT_FORMAT_LABELS[f]).join(', ')} ·{' '}
            {required.maxSizeMb} Mo au plus
          </p>
          {doc && (
            <p className="mt-1 text-sm text-navy">
              {doc.fileName}{' '}
              <Badge
                tone={
                  doc.status === 'accepted'
                    ? 'success'
                    : doc.status === 'rejected'
                      ? 'danger'
                      : 'neutral'
                }
              >
                {doc.status === 'pending'
                  ? 'Envoyée'
                  : APPLICATION_DOCUMENT_STATUS_LABELS[doc.status]}
              </Badge>
            </p>
          )}
          {doc?.comment && <p className="text-sm text-danger">{doc.comment}</p>}
        </div>
        <div className="flex gap-2">
          <input
            ref={input}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              ev.target.value = '';
              if (file) void upload(file);
            }}
          />
          <Button
            size="sm"
            variant={doc ? 'secondary' : 'primary'}
            icon={<Upload className="size-4" />}
            loading={busy}
            onClick={() => input.current?.click()}
          >
            {doc ? 'Remplacer' : 'Ajouter'}
          </Button>
          {doc && doc.status !== 'accepted' && (
            <Button
              size="sm"
              variant="ghost"
              aria-label="Retirer la pièce"
              icon={<Trash2 className="size-4" />}
              disabled={busy}
              onClick={() => void remove()}
            />
          )}
        </div>
      </div>
    </li>
  );
}

function Recap({ app, me }: { app: ApplicantApplicationDto; me: MeResponse }) {
  const missingDocs = app.requiredDocuments.filter(
    (r) =>
      r.isRequired &&
      !app.documents.some((d) => d.requiredDocumentId === r.id && d.status !== 'rejected'),
  );
  const rows: [string, string][] = [
    ['Formation', app.programName ?? '—'],
    ...(app.campusName ? ([['Campus', app.campusName]] as [string, string][]) : []),
    ['Candidat', `${app.firstName} ${app.lastName}`],
    ['Né(e) le', `${frDate(app.birthDate)}${app.birthPlace ? ` à ${app.birthPlace}` : ''}`],
    ['Contact', [app.phone, app.email].filter(Boolean).join(' · ')],
    [
      'Diplôme',
      [app.lastDiploma, app.diplomaSeries, app.diplomaYear].filter(Boolean).join(' · ') || '—',
    ],
    ['Pièces fournies', `${app.documents.length} / ${app.requiredDocuments.length}`],
  ];
  return (
    <div className="space-y-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium text-navy">{v}</dd>
          </div>
        ))}
      </dl>
      {missingDocs.length > 0 && (
        <Alert tone="warning">
          Pièces manquantes : {missingDocs.map((d) => d.label).join(', ')}.
        </Alert>
      )}
      {!me.user.emailVerified && (
        <Alert tone="warning">Confirmez votre adresse e-mail avant de déposer le dossier.</Alert>
      )}
      <p className="text-sm text-muted">
        En déposant votre dossier, vous certifiez l’exactitude des informations fournies. Vous ne
        pourrez plus le modifier, sauf si l’établissement vous demande de le compléter.
      </p>
    </div>
  );
}

// ─── Suivi du dossier déposé ───────────────────────────────────────────────────

function Follow({
  base,
  app,
  reload,
}: {
  base: string;
  app: ApplicantApplicationDto;
  reload: () => void;
}) {
  const toast = useToast();
  const [withdrawing, setWithdrawing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function withdraw() {
    setBusy(true);
    const result = await apiFetch(`${base}/withdraw`, { method: 'POST', body: {} });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    setWithdrawing(false);
    toast.success('Votre dossier a été retiré.');
    reload();
  }

  async function acknowledgement() {
    const result = await downloadFile(`${base}/acknowledgement.pdf`);
    if (!result.ok) toast.error(result.error.message);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Card
        title={app.campaign.title}
        description={`Dossier ${app.number ?? '—'} · ${app.programName ?? ''}`}
        actions={
          <>
            {app.submittedAt && (
              <Button
                variant="secondary"
                icon={<FileDown className="size-4" />}
                onClick={() => void acknowledgement()}
              >
                Accusé de réception
              </Button>
            )}
            {app.canWithdraw && (
              <Button variant="ghost" onClick={() => setWithdrawing(true)}>
                Retirer mon dossier
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-muted">Statut :</span>
            <ApplicationStatusBadge status={app.status} />
          </div>
          {app.status === 'pending_payment' && (
            <Alert tone="warning">
              Votre dossier sera étudié dès réception des frais de candidature (
              {fcfa(app.feeAmount)}). Réglez-les auprès de l’établissement en indiquant votre numéro
              de dossier {app.number}.
            </Alert>
          )}
          {app.status === 'accepted' && (
            <Alert tone="success">
              Félicitations : vous êtes admis(e). L’établissement vous contactera pour finaliser
              votre inscription.
            </Alert>
          )}
          <ul className="divide-y divide-line">
            {app.documents.map((d) => (
              <li key={d.id} className="flex items-center justify-between py-2">
                <span className="text-navy">{d.label}</span>
                <Badge
                  tone={
                    d.status === 'accepted'
                      ? 'success'
                      : d.status === 'rejected'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {d.status === 'pending'
                    ? 'Envoyée'
                    : APPLICATION_DOCUMENT_STATUS_LABELS[d.status]}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <Card title="Suivi">
        <ol className="space-y-3 border-l border-line pl-4 text-sm">
          {[...app.history].reverse().map((h) => (
            <li key={h.id} className="relative">
              <span
                className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-primary"
                aria-hidden
              />
              <p className="font-medium text-navy">{APPLICATION_STATUS_LABELS[h.toStatus]}</p>
              <p className="text-xs text-muted">{frDate(h.createdAt)}</p>
              {h.reason && <p className="text-muted">{h.reason}</p>}
            </li>
          ))}
        </ol>
      </Card>
      <ConfirmDialog
        open={withdrawing}
        title="Retirer votre dossier ?"
        message="Votre candidature sera annulée. Vous pourrez en commencer une nouvelle tant que la campagne est ouverte."
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={() => void withdraw()}
        onClose={() => setWithdrawing(false)}
      />
    </div>
  );
}

'use client';

import type {
  ApplicantApplicationDto,
  MeResponse,
  PublicAdmissionsDto,
  PublicCampaignDto,
} from '@educore/validation';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileWarning,
  GraduationCap,
  LogOut,
  MailWarning,
  Plus,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApplicationStatusBadge, fcfa, frDate } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { EducoreMark } from '@/components/ui/educore-mark';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { ApplicationWizard } from './wizard';

/**
 * Espace candidat public d'un établissement : campagnes ouvertes, création de compte ou connexion, dossiers en
 * cours. Les règles (campagne ouverte, pièces, dépôt) sont vérifiées par l'API.
 */
/**
 * `embedded` : affiché dans une page du site de l'établissement (sans l'en-tête ni le pied de page du portail).
 */
export function CandidatePortal({ slug, embedded = false }: { slug: string; embedded?: boolean }) {
  const info = useApi<PublicAdmissionsDto>(`/public/admissions/${slug}`);
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined);
  const [openId, setOpenId] = useState<string | null>(null);

  const loadMe = useCallback(async () => {
    const result = await apiFetch<MeResponse>('/auth/me');
    setMe(result.ok && result.data.state === 'active' ? result.data : null);
  }, []);
  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  if (info.loading && !info.data)
    return (
      <Shell embedded={embedded}>
        <Loading />
      </Shell>
    );
  if (info.error) {
    return (
      <Shell embedded={embedded}>
        {info.error.status === 404 ? (
          <EmptyState title="Page introuvable">
            Cet établissement n’existe pas ou ne reçoit pas de candidatures en ligne.
          </EmptyState>
        ) : (
          <LoadError message={info.error.message} onRetry={info.reload} />
        )}
      </Shell>
    );
  }
  const data = info.data!;

  return (
    <Shell
      embedded={embedded}
      institution={data.institution}
      me={me ?? null}
      onLogout={() => void loadMe()}
    >
      {openId && me ? (
        <ApplicationWizard
          slug={slug}
          id={openId}
          me={me}
          campaigns={data.campaigns}
          campuses={data.campuses}
          onBack={() => setOpenId(null)}
        />
      ) : me ? (
        // Candidat connecté : ses dossiers d'abord, les campagnes ensuite.
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-6">
            <MyApplications slug={slug} me={me} campaigns={data.campaigns} onOpen={setOpenId} />
          </div>
          <Campaigns campaigns={data.campaigns} />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Campaigns campaigns={data.campaigns} />
          <div className="space-y-6">
            {me === undefined ? (
              <Loading />
            ) : (
              <AuthPanel slug={slug} onSignedIn={() => void loadMe()} />
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

function Shell({
  children,
  institution,
  me,
  onLogout,
  embedded = false,
}: {
  children: React.ReactNode;
  embedded?: boolean;
  institution?: PublicAdmissionsDto['institution'];
  me?: MeResponse | null;
  onLogout?: () => void;
}) {
  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' });
    onLogout?.();
  }
  if (embedded) {
    return (
      <div>
        {me && (
          <div className="mb-4 flex items-center justify-end gap-3 text-sm">
            <span className="text-navy">
              {me.user.firstName} {me.user.lastName}
            </span>
            <Button
              variant="ghost"
              size="sm"
              icon={<LogOut className="size-4" />}
              onClick={() => void logout()}
            >
              Déconnexion
            </Button>
          </div>
        )}
        {children}
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-4 sm:px-6">
          {institution?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- logo servi par l'API
            <img src={institution.logoUrl} alt="" className="h-12 max-w-40 object-contain" />
          ) : (
            <EducoreMark className="size-11" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-navy">
              {institution?.name ?? 'Candidature en ligne'}
            </p>
            <p className="text-sm text-muted">
              Candidature en ligne{institution?.city ? ` · ${institution.city}` : ''}
            </p>
          </div>
          {me && (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden text-navy sm:inline">
                {me.user.firstName} {me.user.lastName}
              </span>
              <Button
                variant="ghost"
                size="sm"
                icon={<LogOut className="size-4" />}
                onClick={() => void logout()}
              >
                Déconnexion
              </Button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      <footer className="pb-8 text-center text-xs text-muted">Propulsé par EDUCORE</footer>
    </div>
  );
}

/** Formations d'une campagne, regroupées comme sur le site : Masters, Licences, puis formations professionnelles. */
function CampaignPrograms({ programs }: { programs: PublicCampaignDto['programs'] }) {
  const groups = [
    { label: 'Masters', items: programs.filter((p) => /^master/i.test(p.name)) },
    { label: 'Licences', items: programs.filter((p) => /^licence/i.test(p.name)) },
    {
      label: 'Formations professionnelles',
      items: programs.filter((p) => !/^(master|licence)/i.test(p.name)),
    },
  ].filter((g) => g.items.length > 0);
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">
        Formations proposées ({programs.length})
      </p>
      <div className="mt-2 space-y-3">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="mb-1.5 text-xs font-medium text-primary">{g.label}</p>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {g.items.map((p) => (
                <li key={p.id} className="flex items-start gap-2.5 px-3 py-2 text-sm">
                  <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1 text-navy">{p.name}</span>
                  {p.levelName && (
                    <span className="shrink-0 rounded-full bg-primary-light px-2 py-0.5 text-xs font-medium text-primary">
                      {p.levelName}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function Campaigns({ campaigns }: { campaigns: PublicCampaignDto[] }) {
  return (
    <Card
      title="Campagnes ouvertes"
      description="Choisissez une campagne, puis créez votre compte pour constituer votre dossier."
    >
      {campaigns.length === 0 ? (
        <EmptyState title="Aucune campagne ouverte" icon={<CalendarDays className="size-5" />}>
          Les candidatures ne sont pas ouvertes actuellement. Revenez plus tard.
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {campaigns.map((c) => (
            <li key={c.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-navy">{c.title}</p>
                  <p className="text-sm text-muted">
                    Année {c.academicYearName} ·{' '}
                    {c.closesOn ? `jusqu’au ${frDate(c.closesOn)}` : 'admissions toute l’année'}
                  </p>
                </div>
                <span className="rounded-full bg-primary-light px-3 py-1 text-sm font-medium text-primary">
                  {c.applicationFee === '0' ? 'Gratuit' : `Frais : ${fcfa(c.applicationFee)}`}
                </span>
              </div>
              {c.description && (
                <p className="mt-3 rounded-lg bg-surface px-3 py-2.5 text-sm leading-relaxed whitespace-pre-line text-navy">
                  {c.description}
                </p>
              )}
              <CampaignPrograms programs={c.programs} />
              {c.conditions && (
                <details className="group mt-4 rounded-lg border border-line text-sm">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 font-medium text-primary [&::-webkit-details-marker]:hidden">
                    Conditions d’admission
                    <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="border-t border-line px-3 py-2.5 leading-relaxed whitespace-pre-line text-navy">
                    {c.conditions}
                  </p>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AuthPanel({ slug, onSignedIn }: { slug: string; onSignedIn: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    website: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (mode === 'register') {
      const result = await apiFetch<{ message: string }>(`/public/admissions/${slug}/register`, {
        method: 'POST',
        body: form,
      });
      setBusy(false);
      if (!result.ok) return setError(result.error);
      setNotice(result.data.message);
      setMode('login');
      return;
    }
    const result = await apiFetch<{ state: string }>('/auth/login', {
      method: 'POST',
      body: { email: form.email, password: form.password },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    if (result.data.state !== 'active') {
      setNotice(
        'Votre compte demande une étape de sécurité : connectez-vous depuis la page de connexion, puis revenez ici.',
      );
      return;
    }
    onSignedIn();
  }

  return (
    <Card title={mode === 'register' ? 'Créer mon compte candidat' : 'Me connecter'}>
      <div className="mb-4 flex gap-1 rounded-lg bg-surface p-1 text-sm">
        {(['register', 'login'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`flex-1 rounded-md px-3 py-1.5 font-medium ${mode === m ? 'bg-white text-navy shadow-sm' : 'text-muted'}`}
          >
            {m === 'register' ? 'Créer un compte' : 'J’ai déjà un compte'}
          </button>
        ))}
      </div>
      {notice && <Alert tone="info">{notice}</Alert>}
      <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
        {mode === 'register' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Prénom(s)"
              autoComplete="given-name"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              error={fieldError(error, 'firstName')}
            />
            <Field
              label="Nom"
              autoComplete="family-name"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              error={fieldError(error, 'lastName')}
            />
          </div>
        )}
        <Field
          label="Adresse e-mail"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          error={fieldError(error, 'email')}
        />
        <Field
          label="Mot de passe"
          type="password"
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={fieldError(error, 'password')}
          hint={
            mode === 'register'
              ? '10 caractères au moins, avec une lettre et un chiffre.'
              : undefined
          }
        />
        {/* Champ piège : invisible pour les personnes, rempli par les robots. */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          value={form.website}
          onChange={(e) => setForm({ ...form, website: e.target.value })}
          aria-hidden
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <Button type="submit" loading={busy} className="w-full">
          {mode === 'register' ? 'Créer mon compte' : 'Me connecter'}
        </Button>
        {mode === 'login' && (
          <p className="text-center text-sm">
            <Link href="/mot-de-passe-oublie" className="text-primary hover:underline">
              Mot de passe oublié ?
            </Link>
          </p>
        )}
      </form>
    </Card>
  );
}

function MyApplications({
  slug,
  me,
  campaigns,
  onOpen,
}: {
  slug: string;
  me: MeResponse;
  campaigns: PublicCampaignDto[];
  onOpen: (id: string) => void;
}) {
  const toast = useToast();
  const apps = useApi<ApplicantApplicationDto[]>(`/public/admissions/${slug}/applications`);
  const [starting, setStarting] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  async function start(campaignId: string) {
    setStarting(campaignId);
    const result = await apiFetch<ApplicantApplicationDto>(
      `/public/admissions/${slug}/applications`,
      {
        method: 'POST',
        body: { campaignId },
      },
    );
    setStarting(null);
    if (!result.ok) return toast.error(result.error.message);
    onOpen(result.data.id);
  }

  async function resend() {
    setResending(true);
    const result = await apiFetch('/auth/email/verification', { method: 'POST' });
    setResending(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('E-mail de confirmation envoyé.');
  }

  const active = new Set(
    (apps.data ?? []).filter((a) => a.status !== 'cancelled').map((a) => a.campaign.id),
  );

  return (
    <>
      {!me.user.emailVerified && (
        <Alert tone="warning">
          <span className="flex items-start gap-2">
            <MailWarning className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Confirmez votre adresse e-mail (lien envoyé à {me.user.email}) : c’est nécessaire pour
              déposer votre dossier.{' '}
              <button
                type="button"
                className="font-medium underline"
                disabled={resending}
                onClick={() => void resend()}
              >
                Renvoyer l’e-mail
              </button>
            </span>
          </span>
        </Alert>
      )}
      <Card title="Mes dossiers">
        {apps.loading && !apps.data ? (
          <Loading />
        ) : apps.error ? (
          <LoadError message={apps.error.message} onRetry={apps.reload} />
        ) : (
          <div className="space-y-4">
            {(apps.data ?? []).map((a) => (
              <ApplicationCard key={a.id} app={a} onOpen={() => onOpen(a.id)} />
            ))}
            {campaigns
              .filter((c) => !active.has(c.id))
              .map((c) => (
                <Button
                  key={c.id}
                  variant="secondary"
                  className="w-full justify-center"
                  icon={<Plus className="size-4" />}
                  loading={starting === c.id}
                  onClick={() => void start(c.id)}
                >
                  Commencer un dossier : {c.title}
                </Button>
              ))}
            {(apps.data ?? []).length === 0 && campaigns.length === 0 && (
              <p className="text-sm text-muted">Aucune campagne ouverte pour le moment.</p>
            )}
          </div>
        )}
      </Card>
    </>
  );
}

/** Étape suivante d'un dossier, vue par le candidat : message, ton et libellé du bouton. */
function nextStep(
  a: ApplicantApplicationDto,
  missing: number,
): { tone: 'action' | 'wait' | 'success' | 'closed'; text: string; button: string } {
  switch (a.status) {
    case 'draft':
      return {
        tone: 'action',
        text:
          missing > 0
            ? `Votre dossier n’est pas encore envoyé : il reste ${missing} pièce${missing > 1 ? 's' : ''} à ajouter, puis vous pourrez le déposer.`
            : 'Toutes les pièces sont là : vérifiez vos informations et déposez votre dossier.',
        button: missing > 0 ? 'Compléter mon dossier' : 'Vérifier et déposer',
      };
    case 'incomplete':
      return {
        tone: 'action',
        text:
          missing > 0
            ? `L’établissement attend des compléments : ${missing} pièce${missing > 1 ? 's' : ''} à ajouter ou à remplacer.`
            : 'L’établissement attend des compléments : ouvrez votre dossier pour voir ce qui est demandé.',
        button: 'Compléter mon dossier',
      };
    case 'pending_payment':
      return {
        tone: 'action',
        text: 'Il reste à régler les frais de dossier pour que votre candidature soit étudiée.',
        button: 'Voir le paiement',
      };
    case 'submitted':
    case 'under_review':
    case 'shortlisted':
      return {
        tone: 'wait',
        text: 'Votre dossier est bien reçu et en cours d’étude. Vous serez prévenu(e) par e-mail de la décision.',
        button: 'Voir mon dossier',
      };
    case 'accepted':
      return {
        tone: 'success',
        text: 'Félicitations, vous êtes admis(e) ! L’établissement vous contactera pour votre inscription.',
        button: 'Voir mon dossier',
      };
    case 'waitlisted':
      return {
        tone: 'wait',
        text: 'Vous êtes sur liste d’attente : vous serez prévenu(e) par e-mail si une place se libère.',
        button: 'Voir mon dossier',
      };
    default:
      return { tone: 'closed', text: 'Ce dossier est clos.', button: 'Voir mon dossier' };
  }
}

const STEP_STYLES = {
  action: { box: 'border-warning/40 bg-warning/10', icon: FileWarning, color: 'text-warning' },
  wait: { box: 'border-primary/20 bg-primary-light', icon: Clock, color: 'text-primary' },
  success: { box: 'border-success/30 bg-success/10', icon: CheckCircle2, color: 'text-success' },
  closed: { box: 'border-line bg-surface', icon: XCircle, color: 'text-muted' },
} as const;

/** Carte d'un dossier : formation, avancement des pièces, étape suivante et bouton d'action bien visible. */
/**
 * Étapes du dossier, affichées au candidat (non cliquables) : l'étape où en est le dossier est en vert, les autres
 * en gris. Le libellé de l'étape en cours précise la situation (compléments demandés, frais, décision).
 */
const TRACK: {
  label: string;
  statuses: Partial<Record<ApplicantApplicationDto['status'], string>>;
}[] = [
  { label: 'Dossier créé', statuses: { draft: 'Dossier créé' } },
  {
    label: 'Dossier déposé',
    statuses: { submitted: 'Dossier déposé', pending_payment: 'Frais de dossier' },
  },
  {
    label: 'Vérification',
    statuses: { under_review: 'Vérification', incomplete: 'Compléments demandés' },
  },
  { label: 'Présélection', statuses: { shortlisted: 'Présélection' } },
  {
    label: 'Décision',
    statuses: { accepted: 'Admis(e)', refused: 'Non retenu(e)', waitlisted: 'Liste d’attente' },
  },
];

function ApplicationTracker({ status }: { status: ApplicantApplicationDto['status'] }) {
  const current = TRACK.findIndex((s) => status in s.statuses);
  return (
    <ol className="mt-4 flex items-start" aria-label="Avancement du dossier">
      {TRACK.map((s, i) => {
        const active = i === current;
        return (
          <li
            key={s.label}
            className="relative flex flex-1 flex-col items-center text-center"
            aria-current={active ? 'step' : undefined}
          >
            {i > 0 && (
              <span
                aria-hidden
                className="absolute top-3.5 right-1/2 h-0.5 w-full -translate-y-1/2 bg-line"
              />
            )}
            <span
              className={`relative z-10 flex size-7 items-center justify-center rounded-full text-xs font-semibold ${
                active
                  ? 'bg-success text-white ring-4 ring-success/20'
                  : 'bg-surface text-muted ring-1 ring-line'
              }`}
            >
              {i + 1}
            </span>
            <span
              className={`mt-1.5 px-0.5 text-[11px] leading-tight sm:text-xs ${
                active ? 'font-semibold text-success' : 'text-muted'
              }`}
            >
              {active ? (s.statuses[status] ?? s.label) : s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ApplicationCard({ app, onOpen }: { app: ApplicantApplicationDto; onOpen: () => void }) {
  const required = app.requiredDocuments.filter((r) => r.isRequired);
  const provided = (id: string) =>
    app.documents.some((d) => d.requiredDocumentId === id && d.status !== 'rejected');
  const done = required.filter((r) => provided(r.id)).length;
  const missing = required.length - done;
  const step = nextStep(app, missing);
  const style = STEP_STYLES[step.tone];
  const StepIcon = style.icon;
  const pct = required.length ? Math.round((done * 100) / required.length) : 100;
  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-navy">{app.programName ?? 'Formation à choisir'}</p>
          <p className="mt-0.5 text-sm text-muted">
            {app.campaign.title}
            {app.number ? ` · dossier ${app.number}` : ''}
          </p>
        </div>
        <ApplicationStatusBadge status={app.status} />
      </div>

      <ApplicationTracker status={app.status} />

      {required.length > 0 && (
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs">
            <span className="font-medium text-navy">Pièces obligatoires</span>
            <span className="tabular-nums text-muted">
              {done} / {required.length}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface">
            <div
              className={
                missing > 0 ? 'h-full rounded-full bg-warning' : 'h-full rounded-full bg-success'
              }
              style={{ width: `${pct}%` }}
            />
          </div>
          {missing > 0 && step.tone === 'action' && (
            <p className="mt-2 text-xs text-muted">
              À fournir :{' '}
              {required
                .filter((r) => !provided(r.id))
                .map((r) => r.label)
                .join(', ')}
              .
            </p>
          )}
        </div>
      )}

      <div className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3 text-sm ${style.box}`}>
        <StepIcon className={`mt-0.5 size-4 shrink-0 ${style.color}`} aria-hidden />
        <p className="text-navy">{step.text}</p>
      </div>

      <Button
        className="mt-4 w-full justify-center"
        variant={step.tone === 'action' ? 'primary' : 'secondary'}
        onClick={onOpen}
      >
        {step.button}
        <ArrowRight className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

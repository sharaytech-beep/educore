'use client';

import type {
  ApplicantApplicationDto,
  MeResponse,
  PublicAdmissionsDto,
  PublicCampaignDto,
} from '@educore/validation';
import { CalendarDays, LogOut, MailWarning, Plus } from 'lucide-react';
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
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Campaigns campaigns={data.campaigns} />
          <div className="space-y-6">
            {me === undefined ? (
              <Loading />
            ) : me ? (
              <MyApplications slug={slug} me={me} campaigns={data.campaigns} onOpen={setOpenId} />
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
                <p className="mt-2 text-sm whitespace-pre-line text-navy">{c.description}</p>
              )}
              <p className="mt-2 text-sm text-navy">
                <span className="text-muted">Formations : </span>
                {c.programs
                  .map((p) => p.name + (p.levelName ? ` (${p.levelName})` : ''))
                  .join(', ')}
              </p>
              {c.conditions && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer font-medium text-primary">
                    Conditions d’admission
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-navy">{c.conditions}</p>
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
          <div className="space-y-3">
            {(apps.data ?? []).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onOpen(a.id)}
                className="w-full rounded-xl border border-line p-4 text-left hover:border-primary"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-navy">{a.campaign.title}</p>
                  <ApplicationStatusBadge status={a.status} />
                </div>
                <p className="mt-1 text-sm text-muted">
                  {a.programName ?? 'Formation à choisir'}
                  {a.number ? ` · dossier ${a.number}` : ''}
                </p>
              </button>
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

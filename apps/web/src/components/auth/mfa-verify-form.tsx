'use client';

import type { MfaCodeSentDto } from '@educore/validation';
import { MailCheck, RotateCw, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, type ApiError } from '@/lib/api-client';
import { LogoutButton } from './logout-button';

/** Délai avant de pouvoir redemander un code (même valeur que l'API, D-84). */
const RESEND_SECONDS = 60;

export function MfaVerifyForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Le code part à la connexion : on attend une minute avant de proposer d'en redemander un.
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    const result = await apiFetch('/auth/mfa/verify', { body: { code: code.replace(/\s/g, '') } });
    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }
    // La page d'accueil redirige vers l'étape suivante si besoin (choix de l'établissement…).
    router.replace('/');
    router.refresh();
  }

  async function resend() {
    setSending(true);
    setError(null);
    setNotice(null);
    const result = await apiFetch<MfaCodeSentDto>('/auth/mfa/send', { body: {} });
    setSending(false);
    if (result.ok) {
      setResendAt(new Date(result.data.resendAfter).getTime());
      setNotice(`Nouveau code envoyé à ${result.data.sentTo}.`);
      setCode('');
      return;
    }
    const retry = result.error.details?.find((d) => d.path === 'resendAfter')?.message;
    if (retry) setResendAt(new Date(retry).getTime());
    setError(result.error);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && (
        <Alert tone="error">
          {error.details?.[0]?.path === 'code' ? error.details[0].message : error.message}
        </Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      <Field
        label="Code reçu par e-mail"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={7}
        required
        placeholder="••••••"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ''))}
        leading={<MailCheck className="size-4" />}
        className="h-14 rounded-xl bg-surface/60 text-center text-2xl font-semibold tracking-[0.5em] focus:bg-white"
        hint="Pensez à regarder dans les courriers indésirables (spam)."
      />
      <Button
        type="submit"
        className="h-12 w-full rounded-xl bg-gradient-to-r from-[#8B3DFF] to-primary text-[0.95rem] shadow-lg shadow-primary/30 hover:brightness-110"
        loading={loading}
        disabled={code.replace(/\s/g, '').length !== 6}
        icon={<ShieldCheck className="size-4" />}
      >
        Valider
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
          onClick={() => void resend()}
          disabled={wait > 0 || sending}
        >
          <RotateCw className={`size-3.5 ${sending ? 'animate-spin' : ''}`} aria-hidden />
          {wait > 0 ? `Renvoyer le code (${wait} s)` : 'Renvoyer le code'}
        </button>
        <LogoutButton variant="link" />
      </div>
    </form>
  );
}

'use client';

import type { PublicVerificationDto } from '@educore/validation';
import { CircleAlert, CircleCheck, CircleX, Clock, Search, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4 sm:px-6">
          <div className="flex size-11 items-center justify-center rounded-xl bg-navy text-white">
            <ShieldCheck className="size-5" aria-hidden />
          </div>
          <div>
            <p className="text-lg font-semibold text-navy">Vérification de document</p>
            <p className="text-sm text-muted">Authenticité des documents officiels EDUCORE</p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

/** Saisie manuelle du code imprimé sous le QR. */
export function VerifyForm({ initial = '' }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const normalized = code.replace(/[\s-]/g, '').toUpperCase();
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white p-5 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (normalized) router.push(`/verifier/${encodeURIComponent(normalized)}`);
      }}
    >
      <div className="min-w-60 flex-1">
        <Field
          label="Code de vérification"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="20 caractères, figurant dans le lien sous le QR"
          autoComplete="off"
        />
      </div>
      <Button type="submit" icon={<Search className="size-4" />} disabled={!normalized}>
        Vérifier
      </Button>
    </form>
  );
}

export function VerifyHome() {
  return (
    <Shell>
      <p className="text-sm text-muted">
        Scannez le QR code d’un document émis par un établissement utilisant EDUCORE, ou saisissez
        son code de vérification. Seuls la nature du document, l’établissement, les dates et l’état
        sont affichés : aucune donnée personnelle n’est publiée.
      </p>
      <VerifyForm />
    </Shell>
  );
}

const STATES = {
  valid: {
    icon: CircleCheck,
    title: 'Document authentique et valide',
    text: 'Ce document a bien été émis par l’établissement indiqué et n’a pas été révoqué.',
    tone: 'border-success/40 bg-success/5 text-success',
  },
  expired: {
    icon: Clock,
    title: 'Document authentique, validité dépassée',
    text: 'Ce document a bien été émis par l’établissement indiqué, mais sa date de validité est passée.',
    tone: 'border-warning/40 bg-warning/5 text-warning',
  },
  revoked: {
    icon: CircleX,
    title: 'Document révoqué',
    text: 'Ce document a été émis par l’établissement indiqué puis révoqué : il n’est plus valable.',
    tone: 'border-danger/40 bg-danger/5 text-danger',
  },
} as const;

const date = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-SN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Dakar',
  });

export function VerifyResult({ code }: { code: string }) {
  const { data, error, loading, reload } = useApi<PublicVerificationDto>(
    `/public/verify/${encodeURIComponent(code)}`,
  );
  return (
    <Shell>
      {loading && !data ? (
        <Loading label="Vérification en cours…" />
      ) : error?.status === 404 ? (
        <div className="flex gap-4 rounded-xl border border-danger/40 bg-danger/5 p-5">
          <CircleAlert className="size-7 shrink-0 text-danger" aria-hidden />
          <div>
            <p className="text-lg font-semibold text-danger">Document introuvable</p>
            <p className="mt-1 text-sm text-navy">
              Aucun document ne correspond à ce code. Vérifiez la saisie : un document dont le code
              est inconnu ne doit pas être considéré comme authentique.
            </p>
          </div>
        </div>
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data ? (
        <Result data={data} />
      ) : null}
      <VerifyForm />
    </Shell>
  );
}

function Result({ data }: { data: PublicVerificationDto }) {
  const state = STATES[data.status];
  const Icon = state.icon;
  return (
    <div className="space-y-4">
      <div className={cn('flex gap-4 rounded-xl border p-5', state.tone)}>
        <Icon className="size-7 shrink-0" aria-hidden />
        <div>
          <p className="text-lg font-semibold">{state.title}</p>
          <p className="mt-1 text-sm text-navy">{state.text}</p>
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-3 rounded-xl border border-line bg-white p-5 shadow-card sm:grid-cols-[180px_1fr]">
        <dt className="text-sm text-muted">Document</dt>
        <dd className="font-medium text-navy">{data.title}</dd>
        <dt className="text-sm text-muted">Numéro</dt>
        <dd className="font-medium text-navy tabular-nums">{data.number}</dd>
        <dt className="text-sm text-muted">Établissement</dt>
        <dd className="font-medium text-navy">
          {data.institutionName}
          {data.institutionCity ? ` (${data.institutionCity})` : ''}
        </dd>
        <dt className="text-sm text-muted">Titulaire</dt>
        <dd className="font-medium text-navy">{data.holderName}</dd>
        <dt className="text-sm text-muted">Émis le</dt>
        <dd className="font-medium text-navy">{date(data.issuedAt)}</dd>
        {data.validUntil && (
          <>
            <dt className="text-sm text-muted">Valable jusqu’au</dt>
            <dd className="font-medium text-navy">{date(data.validUntil)}</dd>
          </>
        )}
        {data.revokedAt && (
          <>
            <dt className="text-sm text-muted">Révoqué le</dt>
            <dd className="font-medium text-danger">{date(data.revokedAt)}</dd>
          </>
        )}
      </dl>
      <p className="text-xs text-muted">
        Le nom du titulaire est partiellement masqué. Comparez-le avec le document présenté : en cas
        de doute, contactez l’établissement émetteur.
      </p>
    </div>
  );
}

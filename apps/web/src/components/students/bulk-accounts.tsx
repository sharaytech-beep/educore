'use client';

import type {
  OpenStudentAccountsResult,
  StudentAccountTarget,
  StudentAccountsPreview,
} from '@educore/validation';
import { KeyRound, Send } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { CheckboxField } from '@/components/ui/select';
import { Loading } from '@/components/ui/states';
import { apiFetch } from '@/lib/api-client';

/** Taille d'un lot envoyé à l'API : chaque invitation part par e-mail, on avance par petits pas. */
const CHUNK = 10;

type Filters = Record<string, string | undefined>;

interface Outcome {
  invited: number;
  linked: number;
  errors: { target: StudentAccountTarget; message: string }[];
}

/**
 * Envoi groupé des invitations à l'espace étudiant (D-105) pour les étudiants de la liste filtrée : bilan, puis
 * envoi par lots avec l'avancement. Les règles (portée, adresse valable, compte unique) sont appliquées par l'API.
 */
export function BulkAccountsButton({ filters }: { filters: Filters }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        icon={<KeyRound className="size-4" />}
        onClick={() => setOpen(true)}
      >
        Ouvrir les espaces étudiants
      </Button>
      {open && <BulkAccountsDialog filters={filters} onClose={() => setOpen(false)} />}
    </>
  );
}

function BulkAccountsDialog({ filters, onClose }: { filters: Filters; onClose: () => void }) {
  const [preview, setPreview] = useState<StudentAccountsPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resend, setResend] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const stop = useRef(false);

  const query = new URLSearchParams(
    Object.entries(filters).filter((e): e is [string, string] => Boolean(e[1])),
  ).toString();
  useEffect(() => {
    void apiFetch<StudentAccountsPreview>(`/students/accounts/preview?${query}`).then((r) =>
      r.ok ? setPreview(r.data) : setLoadError(r.error.message),
    );
  }, [query]);

  const targets = preview ? [...preview.toInvite, ...(resend ? preview.pending : [])] : [];

  async function send() {
    setSending(true);
    stop.current = false;
    setDone(0);
    const result: Outcome = { invited: 0, linked: 0, errors: [] };
    const byId = new Map(targets.map((t) => [t.id, t]));
    for (let i = 0; i < targets.length && !stop.current; i += CHUNK) {
      const chunk = targets.slice(i, i + CHUNK);
      const r = await apiFetch<OpenStudentAccountsResult>('/students/accounts', {
        body: { studentIds: chunk.map((t) => t.id) },
      });
      if (!r.ok) {
        for (const t of chunk) result.errors.push({ target: t, message: r.error.message });
      } else {
        for (const item of r.data.results) {
          if (item.status === 'invited') result.invited += 1;
          else if (item.status === 'linked') result.linked += 1;
          else if (item.status === 'error') {
            result.errors.push({
              target: byId.get(item.studentId)!,
              message: item.message ?? 'Envoi impossible.',
            });
          }
        }
      }
      setDone(Math.min(i + CHUNK, targets.length));
    }
    setSending(false);
    setOutcome(result);
  }

  return (
    <Dialog
      open
      wide
      onClose={sending ? () => undefined : onClose}
      title="Ouvrir les espaces étudiants"
    >
      {loadError ? (
        <Alert tone="error">{loadError}</Alert>
      ) : !preview ? (
        <Loading />
      ) : outcome ? (
        <div className="space-y-4">
          <Alert tone={outcome.errors.length ? 'warning' : 'success'}>
            {outcome.invited} invitation(s) envoyée(s)
            {outcome.linked > 0 && `, ${outcome.linked} compte(s) existant(s) relié(s)`}
            {outcome.errors.length > 0 && `, ${outcome.errors.length} échec(s)`}.
            {stop.current && ' Envoi arrêté avant la fin.'}
          </Alert>
          {outcome.errors.length > 0 && (
            <TargetList
              title="Non envoyées"
              items={outcome.errors.map((e) => ({ ...e.target, note: e.message }))}
            />
          )}
          <p className="text-sm text-muted">
            Chaque étudiant clique sur le lien reçu (valable 7 jours) pour choisir son mot de passe,
            puis se connecte avec son adresse e-mail.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Fermer</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Étudiants de la liste affichée (année, formation, niveau, classe et statut choisis ; la
            recherche par texte n’est pas prise en compte). Chacun reçoit un e-mail pour créer son
            compte à l’adresse de son dossier.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="À inviter" value={preview.toInvite.length} strong />
            <Stat label="Invitation en attente" value={preview.pending.length} />
            <Stat label="Sans adresse e-mail" value={preview.withoutEmail.length} />
            <Stat label="Espace déjà ouvert" value={preview.linked} />
          </div>
          {preview.closed > 0 && (
            <p className="text-xs text-muted">
              {preview.closed} dossier(s) abandonné(s), exclu(s) ou transféré(s) ignoré(s).
            </p>
          )}
          {preview.pending.length > 0 && (
            <CheckboxField
              label={`Renvoyer aussi les ${preview.pending.length} invitation(s) en attente (l’ancien lien ne fonctionnera plus)`}
              checked={resend}
              disabled={sending}
              onChange={setResend}
            />
          )}
          {preview.withoutEmail.length > 0 && (
            <TargetList
              title="Sans adresse e-mail valable : à compléter dans la fiche"
              items={preview.withoutEmail.map((t) => ({ ...t, note: t.email ?? undefined }))}
            />
          )}
          {sending && (
            <div className="space-y-1">
              <div className="h-2 overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${targets.length ? (done / targets.length) * 100 : 0}%` }}
                />
              </div>
              <p className="text-xs text-muted">
                Envoi : {done} / {targets.length}
              </p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            {sending ? (
              <Button variant="secondary" onClick={() => (stop.current = true)}>
                Arrêter
              </Button>
            ) : (
              <Button variant="secondary" onClick={onClose}>
                Annuler
              </Button>
            )}
            <Button
              loading={sending}
              disabled={targets.length === 0}
              icon={<Send className="size-4" />}
              onClick={() => void send()}
            >
              {targets.length === 0
                ? 'Aucune invitation à envoyer'
                : `Envoyer ${targets.length} invitation(s)`}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Stat({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-line p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`text-2xl font-semibold ${strong ? 'text-primary' : 'text-navy'}`}>{value}</p>
    </div>
  );
}

function TargetList({
  title,
  items,
}: {
  title: string;
  items: (StudentAccountTarget & { note?: string })[];
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-navy">{title}</p>
      <ul className="max-h-44 divide-y divide-line overflow-y-auto rounded-xl border border-line text-sm">
        {items.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
            <Link href={`/etudiants/${t.id}`} className="text-navy hover:text-primary">
              <span className="tabular-nums text-muted">{t.matricule}</span> {t.name}
            </Link>
            {t.note && <span className="truncate text-xs text-muted">{t.note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

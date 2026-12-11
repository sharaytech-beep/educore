'use client';

import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_SCOPES,
  ANNOUNCEMENT_SCOPE_LABELS,
  EXTERNAL_CHANNELS,
  NOTIFICATION_CHANNEL_LABELS,
  type AnnouncementAudienceKey,
  type AnnouncementDto,
  type AnnouncementScopeKey,
  type AnnouncementTargetsDto,
  type ExternalChannel,
  type PaginatedResult,
} from '@educore/validation';
import { Megaphone, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { Pagination } from '@/components/ui/pagination';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { dateTime, relative } from './shared';

function target(a: AnnouncementDto): string {
  return a.scope === 'institution'
    ? ANNOUNCEMENT_SCOPE_LABELS.institution
    : `${ANNOUNCEMENT_SCOPE_LABELS[a.scope]} : ${a.scopeName ?? '—'}`;
}

/** Annonces : reçues par tous ; publiées et publication pour les profils autorisés. */
export function AnnouncementsView() {
  const canPublish = useCan('communication.announcement.publish');
  const [tab, setTab] = useState<'received' | 'published'>('received');
  const [creating, setCreating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const router = useRouter();
  return (
    <div className="space-y-4">
      {canPublish && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-surface p-1" role="tablist">
            {(
              [
                ['received', 'Reçues'],
                ['published', 'Publiées'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium',
                  tab === key ? 'bg-white text-navy shadow-sm' : 'text-muted hover:text-navy',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> Nouvelle annonce
          </Button>
        </div>
      )}
      {tab === 'received' || !canPublish ? (
        <ReceivedAnnouncements reloadKey={reloadKey} />
      ) : (
        <PublishedAnnouncements reloadKey={reloadKey} />
      )}
      {creating && (
        <PublishDialog
          onClose={() => setCreating(false)}
          onPublished={(a) => {
            setCreating(false);
            setTab('published');
            setReloadKey((k) => k + 1);
            router.push(`/communication/annonces/${a.id}`);
          }}
        />
      )}
    </div>
  );
}

function ReceivedAnnouncements({ reloadKey }: { reloadKey: number }) {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<PaginatedResult<AnnouncementDto>>(
    `/communication/announcements?page=${page}&pageSize=10&k=${reloadKey}`,
  );
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data || data.data.length === 0) {
    return (
      <Card>
        <EmptyState icon={<Megaphone className="size-5" />} title="Aucune annonce">
          Les annonces de l’établissement, de votre formation ou de votre classe apparaîtront ici.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className="space-y-3">
      {data.data.map((a) => (
        <Link
          key={a.id}
          href={`/communication/annonces/${a.id}`}
          className="block rounded-xl border border-line bg-white p-4 shadow-sm transition hover:border-primary/40"
        >
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'mt-2 size-2 shrink-0 rounded-full',
                a.readAt ? 'bg-transparent' : 'bg-primary',
              )}
              aria-label={a.readAt ? undefined : 'Non lue'}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className={cn('text-navy', !a.readAt && 'font-semibold')}>{a.title}</p>
                <span className="text-xs text-muted">{relative(a.publishedAt)}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{a.body}</p>
              <p className="mt-2 text-xs text-muted">
                {a.author ?? 'Établissement'} · {target(a)}
              </p>
            </div>
          </div>
        </Link>
      ))}
      <Pagination meta={data.meta} onPage={setPage} unit="annonce(s)" />
    </div>
  );
}

function PublishedAnnouncements({ reloadKey }: { reloadKey: number }) {
  const router = useRouter();
  const [withdrawn, setWithdrawn] = useState('false');
  const columns: DataColumn<AnnouncementDto>[] = [
    {
      key: 'title',
      header: 'Annonce',
      render: (a) => (
        <div>
          <p className="font-medium text-navy">{a.title}</p>
          <p className="text-xs text-muted">{a.author ?? '—'}</p>
        </div>
      ),
    },
    { key: 'target', header: 'Portée', render: (a) => target(a) },
    { key: 'audience', header: 'Public', render: (a) => ANNOUNCEMENT_AUDIENCE_LABELS[a.audience] },
    {
      key: 'channels',
      header: 'Canaux',
      render: (a) =>
        ['Notification', ...a.channels.map((c) => NOTIFICATION_CHANNEL_LABELS[c])].join(', '),
    },
    {
      key: 'recipientCount',
      header: 'Destinataires',
      align: 'right',
      render: (a) => a.recipientCount,
    },
    { key: 'publishedAt', header: 'Publiée le', render: (a) => dateTime(a.publishedAt) },
    {
      key: 'status',
      header: 'Statut',
      render: (a) =>
        a.withdrawn ? <Badge tone="neutral">Retirée</Badge> : <Badge tone="success">Publiée</Badge>,
    },
  ];
  return (
    <DataTable<AnnouncementDto>
      endpoint="/communication/announcements/manage"
      params={{ withdrawn }}
      columns={columns}
      unit="annonce(s)"
      searchPlaceholder="Titre, texte…"
      reloadKey={reloadKey}
      onRowClick={(a) => router.push(`/communication/annonces/${a.id}`)}
      filters={
        <FilterSelect label="Statut" value={withdrawn} onChange={setWithdrawn}>
          <option value="false">Publiées</option>
          <option value="true">Retirées</option>
        </FilterSelect>
      }
      empty={{
        icon: <Megaphone className="size-5" />,
        title: 'Aucune annonce publiée',
        description:
          'Publiez une annonce pour l’établissement, un campus, une formation ou une classe.',
      }}
    />
  );
}

/** Publication : portée, public, canaux externes (la notification interne part toujours). */
function PublishDialog({
  onClose,
  onPublished,
}: {
  onClose: () => void;
  onPublished: (a: AnnouncementDto) => void;
}) {
  const toast = useToast();
  const targets = useApi<AnnouncementTargetsDto>('/communication/announcements/targets');
  const full = targets.data?.full ?? false;
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState<AnnouncementScopeKey | ''>('');
  const [scopeId, setScopeId] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudienceKey>('everyone');
  const [channels, setChannels] = useState<ExternalChannel[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const effectiveScope: AnnouncementScopeKey = scope || (full ? 'institution' : 'class');
  const options =
    effectiveScope === 'campus'
      ? targets.data?.campuses
      : effectiveScope === 'program'
        ? targets.data?.programs
        : effectiveScope === 'class'
          ? targets.data?.classes
          : undefined;

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<AnnouncementDto>('/communication/announcements', {
      method: 'POST',
      body: {
        title,
        body,
        scope: effectiveScope,
        scopeId: effectiveScope === 'institution' ? null : scopeId || null,
        audience,
        channels,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Annonce publiée à ${result.data.recipientCount} destinataire(s).`);
    onPublished(result.data);
  }

  return (
    <Dialog open onClose={onClose} title="Nouvelle annonce" wide>
      {targets.loading && !targets.data ? (
        <Loading />
      ) : targets.error ? (
        <LoadError message={targets.error.message} onRetry={targets.reload} />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field
            label="Titre *"
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
            error={fieldError(error, 'title')}
          />
          <TextArea
            label="Message *"
            value={body}
            rows={6}
            onChange={setBody}
            error={fieldError(error, 'body')}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <SelectField
              label="Portée *"
              value={effectiveScope}
              onChange={(e) => {
                setScope(e.target.value as AnnouncementScopeKey);
                setScopeId('');
              }}
              error={fieldError(error, 'scope')}
            >
              {ANNOUNCEMENT_SCOPES.filter((s) => full || s === 'class').map((s) => (
                <option key={s} value={s}>
                  {ANNOUNCEMENT_SCOPE_LABELS[s]}
                </option>
              ))}
            </SelectField>
            {effectiveScope !== 'institution' && (
              <SelectField
                label={`${effectiveScope === 'campus' ? 'Campus' : effectiveScope === 'program' ? 'Formation' : 'Classe'} *`}
                value={scopeId}
                onChange={(e) => setScopeId(e.target.value)}
                error={fieldError(error, 'scopeId')}
              >
                <option value="">Choisir…</option>
                {(options ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </SelectField>
            )}
            <SelectField
              label="Public *"
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementAudienceKey)}
              error={fieldError(error, 'audience')}
            >
              {ANNOUNCEMENT_AUDIENCES.filter((a) => full || a !== 'staff').map((a) => (
                <option key={a} value={a}>
                  {ANNOUNCEMENT_AUDIENCE_LABELS[a]}
                </option>
              ))}
            </SelectField>
          </div>
          {!full && (targets.data?.classes.length ?? 0) === 0 && (
            <Alert tone="warning">
              Aucune classe ne vous est affectée : vous ne pouvez pas encore publier d’annonce.
            </Alert>
          )}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-navy">Canaux</legend>
            <p className="text-sm text-muted">
              La notification dans EDUCORE part toujours. Cochez les canaux à utiliser en plus ; un
              canal non configuré par l’établissement est ignoré.
            </p>
            <div className="flex flex-wrap gap-4">
              {EXTERNAL_CHANNELS.map((c) => (
                <CheckboxField
                  key={c}
                  label={NOTIFICATION_CHANNEL_LABELS[c]}
                  checked={channels.includes(c)}
                  onChange={(on) =>
                    setChannels((list) => (on ? [...list, c] : list.filter((x) => x !== c)))
                  }
                />
              ))}
            </div>
          </fieldset>
          {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Annuler
            </Button>
            <Button type="submit" loading={busy}>
              <Megaphone className="size-4" aria-hidden /> Publier
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Lecture d'une annonce (marquée lue à l'ouverture) ; retrait motivé par son auteur ou un responsable. */
export function AnnouncementDetail({ id }: { id: string }) {
  const toast = useToast();
  const { data, error, loading, reload, mutate } = useApi<AnnouncementDto>(
    `/communication/announcements/${id}`,
  );
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function withdraw() {
    setBusy(true);
    setActionError(null);
    const result = await apiFetch<AnnouncementDto>(`/communication/announcements/${id}/withdraw`, {
      method: 'POST',
      body: { reason },
    });
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error);
      return;
    }
    mutate(result.data);
    setWithdrawing(false);
    toast.success('Annonce retirée.');
  }

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-navy">{data.title}</h2>
            {data.withdrawn && <Badge tone="neutral">Retirée</Badge>}
          </div>
          <p className="text-xs text-muted">
            {data.author ?? 'Établissement'} · {dateTime(data.publishedAt)}
          </p>
          <p className="whitespace-pre-line text-sm leading-relaxed text-navy">{data.body}</p>
          {data.withdrawn && data.withdrawReason && (
            <Alert tone="warning">Retirée : {data.withdrawReason}</Alert>
          )}
        </div>
      </Card>
      <Card
        title="Diffusion"
        actions={
          data.can.withdraw ? (
            <Button variant="danger" size="sm" onClick={() => setWithdrawing(true)}>
              Retirer
            </Button>
          ) : undefined
        }
      >
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Portée</dt>
            <dd className="text-right text-navy">{target(data)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Public</dt>
            <dd className="text-right text-navy">{ANNOUNCEMENT_AUDIENCE_LABELS[data.audience]}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Canaux</dt>
            <dd className="text-right text-navy">
              {['Notification', ...data.channels.map((c) => NOTIFICATION_CHANNEL_LABELS[c])].join(
                ', ',
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Destinataires</dt>
            <dd className="flex items-center gap-1 text-navy">
              <Users className="size-3.5 text-muted" aria-hidden /> {data.recipientCount}
            </dd>
          </div>
        </dl>
      </Card>
      <ConfirmDialog
        open={withdrawing}
        title="Retirer l’annonce"
        danger
        loading={busy}
        confirmLabel="Retirer"
        onClose={() => setWithdrawing(false)}
        onConfirm={() => void withdraw()}
        message={
          <div className="space-y-3">
            <p>
              L’annonce ne sera plus visible des destinataires. Elle reste conservée dans
              l’historique.
            </p>
            <TextArea
              label="Motif du retrait *"
              value={reason}
              rows={3}
              onChange={setReason}
              error={fieldError(actionError, 'reason')}
            />
          </div>
        }
        error={
          actionError && !Array.isArray(actionError.details) ? (
            <Alert tone="error">{actionError.message}</Alert>
          ) : undefined
        }
      />
    </div>
  );
}

'use client';

import type {
  ContactDto,
  ConversationDetail,
  ConversationDto,
  PaginatedResult,
} from '@educore/validation';
import { MessagesSquare, PenSquare, Search, Send, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { useMe } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { relative } from './shared';

/** Messagerie : liste des conversations à gauche, fil sélectionné à droite. */
export function MessagesView({ conversationId }: { conversationId?: string }) {
  const router = useRouter();
  const [composing, setComposing] = useState(false);
  const list = useApi<PaginatedResult<ConversationDto>>('/communication/conversations?pageSize=50');

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <Card
        title="Conversations"
        actions={
          <Button size="sm" onClick={() => setComposing(true)}>
            <PenSquare className="size-4" aria-hidden /> Nouveau
          </Button>
        }
      >
        {list.loading && !list.data ? (
          <Loading />
        ) : list.error ? (
          <LoadError message={list.error.message} onRetry={list.reload} />
        ) : !list.data || list.data.data.length === 0 ? (
          <EmptyState icon={<MessagesSquare className="size-5" />} title="Aucune conversation">
            Écrivez à l’administration, à un enseignant ou à un étudiant selon vos droits.
          </EmptyState>
        ) : (
          <ul className="-mx-2 divide-y divide-line">
            {list.data.data.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/communication/messages/${c.id}`}
                  className={cn(
                    'block rounded-lg px-2 py-3 hover:bg-surface',
                    c.id === conversationId && 'bg-primary-light',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p
                      className={cn('truncate text-sm text-navy', c.unread > 0 && 'font-semibold')}
                    >
                      {c.subject}
                    </p>
                    <span className="shrink-0 text-[11px] text-muted">
                      {relative(c.lastMessageAt)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted">
                    {c.participants.map((p) => p.name).join(', ')}
                  </p>
                  {c.lastMessage && (
                    <div className="mt-1 flex items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-xs text-muted">
                        {c.lastMessage.senderName} : {c.lastMessage.excerpt}
                      </p>
                      {c.unread > 0 && (
                        <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-white">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {conversationId ? (
        <Thread key={conversationId} id={conversationId} onChanged={list.reload} />
      ) : (
        <Card className="hidden lg:block">
          <EmptyState
            icon={<MessagesSquare className="size-5" />}
            title="Choisissez une conversation"
          >
            Ou commencez-en une nouvelle.
          </EmptyState>
        </Card>
      )}
      {composing && (
        <ComposeDialog
          onClose={() => setComposing(false)}
          onCreated={(c) => {
            setComposing(false);
            list.reload();
            router.push(`/communication/messages/${c.id}`);
          }}
        />
      )}
    </div>
  );
}

function Thread({ id, onChanged }: { id: string; onChanged: () => void }) {
  const me = useMe();
  const { data, error, loading, reload, mutate } = useApi<ConversationDetail>(
    `/communication/conversations/${id}`,
  );
  const [body, setBody] = useState('');
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
    // Lecture marquée côté serveur à l'ouverture : la liste met à jour ses compteurs.
    if (data) onChanged();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.messages.length]);

  async function send() {
    setBusy(true);
    setSendError(null);
    const result = await apiFetch<ConversationDetail>(
      `/communication/conversations/${id}/messages`,
      {
        method: 'POST',
        body: { body },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setSendError(result.error);
      return;
    }
    setBody('');
    mutate(result.data);
  }

  if (loading && !data)
    return (
      <Card>
        <Loading />
      </Card>
    );
  if (error)
    return (
      <Card>
        <LoadError message={error.message} onRetry={reload} />
      </Card>
    );
  if (!data) return null;
  return (
    <Card title={data.subject} description={data.participants.map((p) => p.name).join(', ')}>
      <div className="scroll-thin max-h-[28rem] space-y-3 overflow-y-auto pr-1">
        {data.messages.map((m) => {
          const mine = m.senderId === me.user.id;
          return (
            <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[80%] rounded-xl px-3.5 py-2 text-sm',
                  mine ? 'bg-primary text-white' : 'bg-surface text-navy',
                )}
              >
                {!mine && <p className="text-xs font-semibold">{m.senderName}</p>}
                <p className="whitespace-pre-line">{m.body}</p>
                <p className={cn('mt-1 text-[11px]', mine ? 'text-white/75' : 'text-muted')}>
                  {relative(m.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form
        className="mt-4 space-y-2 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <TextArea
          label="Votre réponse"
          value={body}
          rows={3}
          onChange={setBody}
          error={fieldError(sendError, 'body')}
        />
        {sendError && !Array.isArray(sendError.details) && (
          <Alert tone="error">{sendError.message}</Alert>
        )}
        <div className="flex justify-end">
          <Button type="submit" loading={busy} disabled={!body.trim()}>
            <Send className="size-4" aria-hidden /> Envoyer
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** Nouvelle conversation : destinataires parmi les contacts autorisés (recherche côté serveur). */
function ComposeDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (c: ConversationDetail) => void;
}) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ContactDto[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const contacts = useApi<ContactDto[]>(`/communication/contacts?q=${encodeURIComponent(query)}`);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<ConversationDetail>('/communication/conversations', {
      method: 'POST',
      body: { subject, participantIds: selected.map((c) => c.userId), body },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Message envoyé.');
    onCreated(result.data);
  }

  const available = (contacts.data ?? []).filter(
    (c) => !selected.some((s) => s.userId === c.userId),
  );
  return (
    <Dialog open onClose={onClose} title="Nouveau message" wide>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-navy">Destinataires *</p>
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selected.map((c) => (
                <span
                  key={c.userId}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-1 text-xs font-medium text-primary"
                >
                  {c.name}
                  <button
                    type="button"
                    aria-label={`Retirer ${c.name}`}
                    onClick={() => setSelected((list) => list.filter((x) => x.userId !== c.userId))}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-3 size-4 text-muted"
              aria-hidden
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Rechercher un nom ou une adresse e-mail…"
              aria-label="Rechercher un destinataire"
              className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm text-navy shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="scroll-thin max-h-48 overflow-y-auto rounded-lg border border-line">
            {contacts.loading && !contacts.data ? (
              <p className="px-3 py-3 text-sm text-muted">Recherche…</p>
            ) : available.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted">Aucun contact autorisé ne correspond.</p>
            ) : (
              <ul className="divide-y divide-line">
                {available.map((c) => (
                  <li key={c.userId}>
                    <button
                      type="button"
                      onClick={() => setSelected((list) => [...list, c].slice(0, 20))}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-surface"
                    >
                      <span className="text-navy">{c.name}</span>
                      <span className="truncate text-xs text-muted">{c.detail}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {fieldError(error, 'participantIds') && (
            <p className="text-sm text-danger">{fieldError(error, 'participantIds')}</p>
          )}
        </div>
        <Field
          label="Objet *"
          value={subject}
          maxLength={160}
          onChange={(e) => setSubject(e.target.value)}
          error={fieldError(error, 'subject')}
        />
        <TextArea
          label="Message *"
          value={body}
          rows={5}
          onChange={setBody}
          error={fieldError(error, 'body')}
        />
        {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy} disabled={selected.length === 0}>
            <Send className="size-4" aria-hidden /> Envoyer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

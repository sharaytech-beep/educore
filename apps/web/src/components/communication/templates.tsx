'use client';

import {
  COMMUNICATION_GROUP_LABELS,
  NOTIFICATION_CHANNEL_LABELS,
  type CommunicationEventDto,
  type NotificationChannelKey,
  type NotificationTemplateDto,
  type TemplatePreviewDto,
} from '@educore/validation';
import { Eye, Lock, RotateCcw, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { LabeledSwitch } from './shared';

/**
 * Modèles de messages par événement et par canal : liste des événements à gauche, éditeur à droite avec les
 * variables disponibles (clic pour insérer) et un aperçu rendu par le serveur avec des valeurs d'exemple.
 */
export function TemplatesEditor() {
  const { data, error, loading, reload, mutate } =
    useApi<CommunicationEventDto[]>('/communication/events');
  const [selected, setSelected] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const current = data.find((e) => e.key === selected) ?? data[0]!;
  const groups = [...new Set(data.map((e) => e.group))];

  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
      <Card title="Événements">
        <nav className="-mx-2 space-y-4" aria-label="Événements">
          {groups.map((g) => (
            <div key={g}>
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                {COMMUNICATION_GROUP_LABELS[g]}
              </p>
              <ul>
                {data
                  .filter((e) => e.group === g)
                  .map((e) => (
                    <li key={e.key}>
                      <button
                        type="button"
                        onClick={() => setSelected(e.key)}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm',
                          e.key === current.key
                            ? 'bg-primary-light font-medium text-primary'
                            : 'text-navy hover:bg-surface',
                        )}
                      >
                        <span>{e.label}</span>
                        <span className="flex items-center gap-1">
                          {e.mandatory && (
                            <Lock className="size-3.5 text-muted" aria-label="Obligatoire" />
                          )}
                          {e.templates.some((t) => t.customized) && (
                            <span
                              className="size-2 rounded-full bg-primary"
                              aria-label="Personnalisé"
                            />
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>
      </Card>
      <EventEditor
        key={current.key}
        event={current}
        onSaved={(next) => mutate(data.map((e) => (e.key === next.key ? next : e)))}
      />
    </div>
  );
}

function EventEditor({
  event,
  onSaved,
}: {
  event: CommunicationEventDto;
  onSaved: (e: CommunicationEventDto) => void;
}) {
  const [channel, setChannel] = useState<NotificationChannelKey>('in_app');
  const template = event.templates.find((t) => t.channel === channel)!;
  return (
    <div className="space-y-4">
      <Card
        title={event.label}
        description={
          <span>
            {event.description} Destinataires : {event.audience.toLowerCase()}.
          </span>
        }
        actions={event.mandatory ? <Badge tone="warning">Obligatoire</Badge> : undefined}
      >
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Canaux">
          {event.templates.map((t) => (
            <button
              key={t.channel}
              type="button"
              role="tab"
              aria-selected={t.channel === channel}
              onClick={() => setChannel(t.channel)}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm',
                t.channel === channel
                  ? 'border-primary bg-primary-light text-primary'
                  : 'border-line text-navy hover:bg-surface',
              )}
            >
              {NOTIFICATION_CHANNEL_LABELS[t.channel]}
              <span
                className={cn('size-2 rounded-full', t.active ? 'bg-success' : 'bg-line')}
                aria-label={t.active ? 'actif' : 'inactif'}
              />
            </button>
          ))}
        </div>
      </Card>
      <ChannelEditor key={channel} event={event} template={template} onSaved={onSaved} />
    </div>
  );
}

function ChannelEditor({
  event,
  template,
  onSaved,
}: {
  event: CommunicationEventDto;
  template: NotificationTemplateDto;
  onSaved: (e: CommunicationEventDto) => void;
}) {
  const toast = useToast();
  const hasSubject = template.channel === 'in_app' || template.channel === 'email';
  const [subject, setSubject] = useState(template.subject ?? '');
  const [body, setBody] = useState(template.body);
  const [active, setActive] = useState(template.active);
  const [preview, setPreview] = useState<TemplatePreviewDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lockedActive = event.mandatory && template.channel === 'in_app';

  useEffect(() => {
    const t = setTimeout(() => {
      void apiFetch<TemplatePreviewDto>(
        `/communication/templates/${event.key}/${template.channel}/preview`,
        { method: 'POST', body: { subject: hasSubject ? subject || null : null, body } },
      ).then((r) => {
        if (r.ok) setPreview(r.data);
      });
    }, 300);
    return () => clearTimeout(t);
  }, [event.key, template.channel, hasSubject, subject, body]);

  function insert(variable: string) {
    const tag = `{{${variable}}}`;
    const el = bodyRef.current;
    if (!el) {
      setBody((b) => b + tag);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = body.slice(0, start) + tag + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + tag.length, start + tag.length);
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<CommunicationEventDto>(
      `/communication/templates/${event.key}/${template.channel}`,
      { method: 'PUT', body: { subject: hasSubject ? subject || null : null, body, active } },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success('Modèle enregistré.');
    onSaved(result.data);
  }

  async function reset() {
    setBusy(true);
    const result = await apiFetch<CommunicationEventDto>(
      `/communication/templates/${event.key}/${template.channel}`,
      { method: 'DELETE' },
    );
    setBusy(false);
    setResetting(false);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    const t = result.data.templates.find((x) => x.channel === template.channel)!;
    setSubject(t.subject ?? '');
    setBody(t.body);
    setActive(t.active);
    toast.success('Modèle par défaut rétabli.');
    onSaved(result.data);
  }

  const limit = template.channel === 'sms' ? 459 : template.channel === 'whatsapp' ? 1024 : 4000;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card
        title={`Modèle ${NOTIFICATION_CHANNEL_LABELS[template.channel].toLowerCase()}`}
        description={
          template.customized
            ? `Personnalisé${template.updatedBy ? ` par ${template.updatedBy}` : ''}.`
            : 'Modèle par défaut d’EDUCORE.'
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <LabeledSwitch
            checked={lockedActive ? true : active}
            onChange={setActive}
            disabled={lockedActive}
            label={
              lockedActive
                ? 'Canal actif (obligatoire pour cet événement)'
                : 'Envoyer par ce canal pour cet événement'
            }
          />
          {hasSubject && (
            <Field
              label={template.channel === 'email' ? 'Objet *' : 'Titre de la notification'}
              value={subject}
              maxLength={200}
              onChange={(e) => setSubject(e.target.value)}
              error={fieldError(error, 'subject')}
            />
          )}
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-navy">Message *</span>
            <textarea
              ref={bodyRef}
              rows={template.channel === 'email' ? 9 : 5}
              value={body}
              maxLength={4000}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={fieldError(error, 'body') ? true : undefined}
              className={cn(
                'w-full rounded-lg border bg-white px-3 py-2 font-mono text-sm text-navy shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20',
                fieldError(error, 'body') ? 'border-danger' : 'border-line',
              )}
            />
            <span className="flex justify-between text-xs text-muted">
              <span>
                {template.channel === 'sms'
                  ? 'Les SMS longs sont envoyés en plusieurs parties et coupés à 459 caractères.'
                  : template.channel === 'whatsapp'
                    ? 'Envoyé dans le modèle WhatsApp approuvé de l’établissement (un seul paragraphe).'
                    : 'Variables entre doubles accolades, par exemple {{prenom}}.'}
              </span>
              <span className={cn(body.length > limit && 'text-danger')}>
                {body.length} / {limit}
              </span>
            </span>
            {fieldError(error, 'body') && (
              <span className="block text-sm text-danger">{fieldError(error, 'body')}</span>
            )}
          </label>
          <div>
            <p className="mb-2 text-sm font-medium text-navy">Variables disponibles</p>
            <div className="flex flex-wrap gap-1.5">
              {event.variables.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  title={`${v.label} — ex. ${v.example}`}
                  onClick={() => insert(v.key)}
                  className="rounded-md border border-line bg-surface px-2 py-1 font-mono text-xs text-navy hover:border-primary hover:text-primary"
                >
                  {`{{${v.key}}}`}
                </button>
              ))}
            </div>
          </div>
          {error && !Array.isArray(error.details) && <Alert tone="error">{error.message}</Alert>}
          <div className="flex flex-wrap justify-end gap-2">
            {template.customized && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setResetting(true)}
                disabled={busy}
              >
                <RotateCcw className="size-4" aria-hidden /> Modèle par défaut
              </Button>
            )}
            <Button type="submit" loading={busy}>
              <Save className="size-4" aria-hidden /> Enregistrer
            </Button>
          </div>
        </form>
      </Card>
      <Card title="Aperçu" description="Rendu avec des valeurs d’exemple.">
        {!preview ? (
          <Loading label="Aperçu…" />
        ) : (
          <div className="space-y-3">
            {preview.unknown.length > 0 && (
              <Alert tone="warning">
                Variable(s) inconnue(s) pour cet événement :{' '}
                {preview.unknown.map((v) => `{{${v}}}`).join(', ')}. Elles seraient laissées vides.
              </Alert>
            )}
            <div
              className={cn(
                'rounded-xl border border-line p-4',
                template.channel === 'sms' || template.channel === 'whatsapp'
                  ? 'max-w-sm bg-surface'
                  : 'bg-white',
              )}
            >
              {preview.subject && (
                <p className="mb-2 flex items-center gap-2 font-semibold text-navy">
                  <Eye className="size-4 text-muted" aria-hidden /> {preview.subject}
                </p>
              )}
              <p className="whitespace-pre-line text-sm text-navy">{preview.body || '—'}</p>
            </div>
          </div>
        )}
      </Card>
      <ConfirmDialog
        open={resetting}
        title="Revenir au modèle par défaut"
        message="Le texte personnalisé de ce canal sera remplacé par le modèle par défaut d’EDUCORE."
        confirmLabel="Rétablir"
        loading={busy}
        onClose={() => setResetting(false)}
        onConfirm={() => void reset()}
      />
    </div>
  );
}

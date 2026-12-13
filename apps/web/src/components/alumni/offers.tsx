'use client';

import {
  ALUMNI_OFFER_KINDS,
  ALUMNI_OFFER_KIND_LABELS,
  ALUMNI_OFFER_STATUSES,
  ALUMNI_OFFER_STATUS_LABELS,
  type AlumniOfferDto,
} from '@educore/validation';
import { Briefcase, ExternalLink, Plus, Send, XCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TextArea } from '@/components/admissions/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { FilterSelect } from '@/components/ui/filter-select';
import { SelectField } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { OfferStatusBadge, frDate, useAlumniOverview } from './common';

const orNull = (v: string) => (v.trim() === '' ? null : v.trim());

function OfferDialog({
  offer,
  onClose,
  onSaved,
}: {
  offer: AlumniOfferDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const overview = useAlumniOverview();
  const [form, setForm] = useState({
    kind: offer?.kind ?? 'job',
    title: offer?.title ?? '',
    organization: offer?.organization ?? '',
    location: offer?.location ?? '',
    description: offer?.description ?? '',
    programId: offer?.programId ?? '',
    contactEmail: offer?.contactEmail ?? '',
    applyUrl: offer?.applyUrl ?? '',
    closesOn: offer?.closesOn ?? '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await apiFetch(offer ? `/alumni/offers/${offer.id}` : '/alumni/offers', {
      method: offer ? 'PUT' : 'POST',
      body: {
        kind: form.kind,
        title: form.title,
        organization: form.organization,
        location: orNull(form.location),
        description: form.description,
        programId: orNull(form.programId),
        contactEmail: orNull(form.contactEmail),
        applyUrl: orNull(form.applyUrl),
        closesOn: orNull(form.closesOn),
      },
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success(offer ? 'Offre enregistrée.' : 'Brouillon créé : publiez-le quand il est prêt.');
    onSaved();
  }

  return (
    <Dialog open onClose={onClose} title={offer ? 'Modifier l’offre' : 'Nouvelle offre'} wide>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Type *"
            value={form.kind}
            onChange={(e) => set('kind')(e.target.value)}
            error={fieldError(error, 'kind')}
          >
            {ALUMNI_OFFER_KINDS.map((k) => (
              <option key={k} value={k}>
                {ALUMNI_OFFER_KIND_LABELS[k]}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Anciens visés"
            value={form.programId}
            onChange={(e) => set('programId')(e.target.value)}
            error={fieldError(error, 'programId')}
          >
            <option value="">Tous les anciens</option>
            {overview.data?.programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <div className="sm:col-span-2">
            <Field
              label="Intitulé du poste ou du stage *"
              value={form.title}
              onChange={(e) => set('title')(e.target.value)}
              error={fieldError(error, 'title')}
            />
          </div>
          <Field
            label="Employeur *"
            value={form.organization}
            onChange={(e) => set('organization')(e.target.value)}
            error={fieldError(error, 'organization')}
          />
          <Field
            label="Lieu"
            value={form.location}
            onChange={(e) => set('location')(e.target.value)}
            error={fieldError(error, 'location')}
          />
          <div className="sm:col-span-2">
            <TextArea
              label="Description *"
              value={form.description}
              onChange={set('description')}
              error={fieldError(error, 'description')}
              rows={5}
            />
          </div>
          <Field
            label="E-mail de contact"
            type="email"
            value={form.contactEmail}
            onChange={(e) => set('contactEmail')(e.target.value)}
            error={fieldError(error, 'contactEmail')}
          />
          <Field
            label="Lien pour postuler"
            value={form.applyUrl}
            placeholder="https://…"
            onChange={(e) => set('applyUrl')(e.target.value)}
            error={fieldError(error, 'applyUrl')}
          />
          <Field
            label="Date limite"
            type="date"
            value={form.closesOn}
            onChange={(e) => set('closesOn')(e.target.value)}
            error={fieldError(error, 'closesOn')}
          />
        </fieldset>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Offres publiées par l'établissement : brouillon, publication (anciens prévenus), clôture. */
export function AlumniOffers() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [editing, setEditing] = useState<AlumniOfferDto | 'new' | null>(null);
  const [action, setAction] = useState<{ offer: AlumniOfferDto; kind: 'publish' | 'close' } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  async function run() {
    if (!action) return;
    setBusy(true);
    setFailure(null);
    const res = await apiFetch(`/alumni/offers/${action.offer.id}/${action.kind}`, {
      method: 'POST',
    });
    setBusy(false);
    if (!res.ok) {
      setFailure(res.error.message);
      return;
    }
    toast.success(
      action.kind === 'publish'
        ? 'Offre publiée : les anciens concernés sont prévenus.'
        : 'Offre close.',
    );
    setAction(null);
    reload();
  }

  const columns: DataColumn<AlumniOfferDto>[] = [
    {
      key: 'title',
      header: 'Offre',
      render: (o) => (
        <div>
          <p className="font-medium text-navy">{o.title}</p>
          <p className="text-xs text-muted">
            {o.organization}
            {o.location ? ` · ${o.location}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Type',
      render: (o) => (
        <Badge tone={o.kind === 'job' ? 'info' : 'neutral'}>
          {ALUMNI_OFFER_KIND_LABELS[o.kind]}
        </Badge>
      ),
    },
    { key: 'program', header: 'Anciens visés', render: (o) => o.programName ?? 'Tous' },
    {
      key: 'dates',
      header: 'Dates',
      render: (o) => (
        <div className="text-xs">
          <p className="text-navy">
            {o.publishedAt ? `Publiée le ${frDate(o.publishedAt)}` : 'Non publiée'}
          </p>
          {o.closesOn && <p className="text-muted">Jusqu’au {frDate(o.closesOn)}</p>}
        </div>
      ),
    },
    { key: 'status', header: 'Statut', render: (o) => <OfferStatusBadge status={o.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (o) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {o.status === 'draft' && (
            <Button
              size="sm"
              icon={<Send className="size-4" />}
              onClick={() => setAction({ offer: o, kind: 'publish' })}
            >
              Publier
            </Button>
          )}
          {o.status === 'published' && (
            <Button
              size="sm"
              variant="secondary"
              icon={<XCircle className="size-4" />}
              onClick={() => setAction({ offer: o, kind: 'close' })}
            >
              Clore
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        endpoint="/alumni/offers"
        columns={columns}
        params={{ status: status || undefined, kind: kind || undefined }}
        reloadKey={reloadKey}
        unit="offre(s)"
        searchPlaceholder="Intitulé, employeur, lieu…"
        onRowClick={(o) => (o.status === 'closed' ? undefined : setEditing(o))}
        filters={
          <>
            <FilterSelect label="Statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              {ALUMNI_OFFER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ALUMNI_OFFER_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Type" value={kind} onChange={setKind}>
              <option value="">Emploi et stage</option>
              {ALUMNI_OFFER_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ALUMNI_OFFER_KIND_LABELS[k]}
                </option>
              ))}
            </FilterSelect>
          </>
        }
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Nouvelle offre
          </Button>
        }
        empty={{
          icon: <Briefcase className="size-6" />,
          title: 'Aucune offre',
          description:
            'Publiez les offres d’emploi et de stage reçues des partenaires : les anciens qui l’ont accepté sont prévenus.',
        }}
      />
      {editing && (
        <OfferDialog
          offer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={action !== null}
        title={action?.kind === 'publish' ? 'Publier cette offre ?' : 'Clore cette offre ?'}
        message={
          action?.kind === 'publish' ? (
            <p>
              « {action.offer.title} » sera visible dans l’espace des anciens
              {action.offer.programName ? ` de « ${action.offer.programName} »` : ''}, et ceux qui
              ont accepté de recevoir les offres seront prévenus.
            </p>
          ) : (
            <p>« {action?.offer.title} » ne sera plus proposée aux anciens.</p>
          )
        }
        confirmLabel={action?.kind === 'publish' ? 'Publier' : 'Clore'}
        danger={action?.kind === 'close'}
        loading={busy}
        error={failure ? <Alert tone="error">{failure}</Alert> : undefined}
        onConfirm={run}
        onClose={() => setAction(null)}
      />
    </>
  );
}

/** Carte d'une offre, dans l'espace anciens. */
export function OfferCard({ offer }: { offer: AlumniOfferDto }) {
  return (
    <article className="space-y-3 rounded-xl border border-line bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-navy">{offer.title}</h3>
          <p className="text-sm text-muted">
            {offer.organization}
            {offer.location ? ` · ${offer.location}` : ''}
          </p>
        </div>
        <Badge tone={offer.kind === 'job' ? 'info' : 'neutral'}>
          {ALUMNI_OFFER_KIND_LABELS[offer.kind]}
        </Badge>
      </div>
      <p className="whitespace-pre-line text-sm text-navy">{offer.description}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {offer.closesOn && <span className="text-muted">Jusqu’au {frDate(offer.closesOn)}</span>}
        {offer.contactEmail && (
          <a
            href={`mailto:${offer.contactEmail}`}
            className="font-medium text-primary hover:underline"
          >
            {offer.contactEmail}
          </a>
        )}
        {offer.applyUrl && (
          <a
            href={offer.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            Postuler <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
    </article>
  );
}

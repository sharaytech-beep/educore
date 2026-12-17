'use client';

import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  type AcademicYearDto,
  type CampaignDetail,
  type CampaignDto,
  type EvaluationCriterion,
  type PaginatedResult,
} from '@educore/validation';
import { Archive, FileDown, Megaphone, Plus, Send, Square, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ListToolbar, useListQuery } from '@/components/institution/list-toolbar';
import { useCan, useMe } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { CampaignStatusBadge, fcfa, frDate, TextArea, useProgramOptions } from './shared';

// ─── Liste ─────────────────────────────────────────────────────────────────────

export function CampaignsList() {
  const canManage = useCan('admissions.campaign.manage');
  const router = useRouter();
  const [status, setStatus] = useState('');
  const list = useListQuery({ status });
  const { data, error, loading, reload } = useApi<PaginatedResult<CampaignDto>>(
    `/admission-campaigns?${list.query}`,
  );
  const [creating, setCreating] = useState(false);

  return (
    <Card
      title="Campagnes d’admission"
      description="Une campagne ouvre la candidature en ligne à une ou plusieurs formations, entre deux dates."
      className="space-y-4"
    >
      <ListToolbar
        search={list.search}
        onSearch={list.setSearch}
        placeholder="Rechercher une campagne…"
        actions={
          canManage && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Nouvelle campagne
            </Button>
          )
        }
      >
        <div className="w-48">
          <SelectField
            label="Statut"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              list.setPage(1);
            }}
          >
            <option value="">Tous</option>
            <option value="draft">Brouillon</option>
            <option value="published">Publiée</option>
            <option value="closed">Clôturée</option>
            <option value="archived">Archivée</option>
          </SelectField>
        </div>
      </ListToolbar>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          title="Aucune campagne"
          icon={<Megaphone className="size-5" />}
          action={
            canManage && (
              <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
                Créer une campagne
              </Button>
            )
          }
        >
          Créez une campagne pour recevoir des candidatures en ligne.
        </EmptyState>
      ) : (
        <>
          <Table>
            <THead>
              <Tr>
                <Th>Campagne</Th>
                <Th>Année</Th>
                <Th>Période</Th>
                <Th>Formations</Th>
                <Th align="right">Frais</Th>
                <Th align="right">Dossiers</Th>
                <Th>Statut</Th>
              </Tr>
            </THead>
            <tbody>
              {data.data.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    <Link
                      href={`/admissions/campagnes/${c.id}`}
                      className="font-medium text-navy hover:text-primary"
                    >
                      {c.title}
                    </Link>
                  </Td>
                  <Td>{c.academicYearName}</Td>
                  <Td>
                    {frDate(c.opensOn)} → {c.closesOn ? frDate(c.closesOn) : 'en continu'}
                  </Td>
                  <Td>{c.programs.map((p) => p.programName).join(', ') || '—'}</Td>
                  <Td align="right">
                    {c.applicationFee === '0' ? 'Gratuit' : fcfa(c.applicationFee)}
                  </Td>
                  <Td align="right">{c.applicationCount}</Td>
                  <Td>
                    <CampaignStatusBadge status={c.status} open={c.isOpen} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={data.meta} onPage={list.setPage} unit="campagne(s)" />
        </>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} title="Nouvelle campagne" wide>
        {creating && (
          <CampaignForm
            onCancel={() => setCreating(false)}
            onSaved={(c) => router.push(`/admissions/campagnes/${c.id}`)}
          />
        )}
      </Dialog>
    </Card>
  );
}

// ─── Formulaire ────────────────────────────────────────────────────────────────

function CampaignForm({
  campaign,
  onSaved,
  onCancel,
}: {
  campaign?: CampaignDetail;
  onSaved: (c: CampaignDetail) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const years = useApi<PaginatedResult<AcademicYearDto>>(
    campaign ? null : '/academic-years?pageSize=50',
  );
  const [form, setForm] = useState({
    academicYearId: campaign?.academicYearId ?? '',
    title: campaign?.title ?? '',
    description: campaign?.description ?? '',
    conditions: campaign?.conditions ?? '',
    opensOn: campaign?.opensOn ?? '',
    closesOn: campaign?.closesOn ?? '',
    applicationFee: campaign?.applicationFee ?? '0',
  });
  // Admissions en continu : la campagne reste ouverte sans date de clôture.
  const [continuous, setContinuous] = useState(!!campaign && campaign.closesOn === null);
  const [criteria, setCriteria] = useState<EvaluationCriterion[]>(campaign?.criteria ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const { academicYearId, ...rest } = form;
    const body = {
      ...rest,
      ...(campaign ? {} : { academicYearId }),
      closesOn: continuous ? null : form.closesOn,
      applicationFee: Number(form.applicationFee.replace(/\s/g, '') || 0),
      criteria,
    };
    const result = await apiFetch<CampaignDetail>(
      campaign ? `/admission-campaigns/${campaign.id}` : '/admission-campaigns',
      { method: campaign ? 'PATCH' : 'POST', body },
    );
    setSaving(false);
    if (!result.ok) return setError(result.error);
    toast.success(campaign ? 'Campagne enregistrée.' : 'Campagne créée.');
    onSaved(result.data);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field
            label="Intitulé *"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            error={fieldError(error, 'title')}
            placeholder="Ex. Admissions 2026-2027 — Licence 1"
          />
        </div>
        {!campaign && (
          <SelectField
            label="Année académique *"
            value={form.academicYearId}
            onChange={(e) => set('academicYearId', e.target.value)}
            error={fieldError(error, 'academicYearId')}
          >
            <option value="">Choisir…</option>
            {years.data?.data.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
        )}
        <Field
          label="Frais de candidature (FCFA)"
          inputMode="numeric"
          value={form.applicationFee}
          onChange={(e) => set('applicationFee', e.target.value)}
          error={fieldError(error, 'applicationFee')}
          hint="0 = gratuit"
        />
        <Field
          label="Ouverture *"
          type="date"
          value={form.opensOn}
          onChange={(e) => set('opensOn', e.target.value)}
          error={fieldError(error, 'opensOn')}
        />
        <div className="space-y-2">
          {!continuous && (
            <Field
              label="Clôture *"
              type="date"
              value={form.closesOn}
              onChange={(e) => set('closesOn', e.target.value)}
              error={fieldError(error, 'closesOn')}
            />
          )}
          <label className="flex items-start gap-2 text-sm text-navy">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[#670CD7]"
              checked={continuous}
              onChange={(e) => setContinuous(e.target.checked)}
            />
            <span>
              Admissions en continu
              <span className="block text-muted">
                Pas de date de clôture : les candidatures restent ouvertes toute l’année.
              </span>
            </span>
          </label>
        </div>
        <div className="sm:col-span-2">
          <TextArea
            label="Présentation"
            value={form.description}
            onChange={(v) => set('description', v)}
            rows={3}
            error={fieldError(error, 'description')}
          />
        </div>
        <div className="sm:col-span-2">
          <TextArea
            label="Conditions d’admission"
            value={form.conditions}
            onChange={(v) => set('conditions', v)}
            rows={3}
            hint="Affichées aux candidats avant qu’ils ne commencent leur dossier."
            error={fieldError(error, 'conditions')}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-navy">Grille d’évaluation de la commission</p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<Plus className="size-4" />}
              onClick={() =>
                setCriteria((c) => [...c, { key: `critere${c.length + 1}`, label: '', max: 20 }])
              }
            >
              Critère
            </Button>
          </div>
          {criteria.length === 0 && (
            <p className="text-sm text-muted">
              Aucun critère : les évaluateurs donneront seulement un avis et un commentaire.
            </p>
          )}
          {criteria.map((c, i) => (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_4.5rem_auto] sm:grid-cols-[1fr_7rem_auto] items-end gap-2"
            >
              <Field
                label={`Critère ${i + 1}`}
                value={c.label}
                onChange={(e) =>
                  setCriteria((all) =>
                    all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                  )
                }
                error={fieldError(error, `criteria.${i}.label`)}
              />
              <Field
                label="Sur"
                inputMode="numeric"
                value={String(c.max)}
                onChange={(e) =>
                  setCriteria((all) =>
                    all.map((x, j) => (j === i ? { ...x, max: Number(e.target.value) || 0 } : x)),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                aria-label="Retirer le critère"
                icon={<Trash2 className="size-4" />}
                onClick={() => setCriteria((all) => all.filter((_, j) => j !== i))}
              />
            </div>
          ))}
        </div>
      </fieldset>
      {error && (
        <Alert tone="error">
          {error.details ? 'Corrigez les champs signalés.' : error.message}
        </Alert>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
          Annuler
        </Button>
        <Button type="submit" loading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}

// ─── Détail ────────────────────────────────────────────────────────────────────

export function CampaignDetailView({ id }: { id: string }) {
  const canManage = useCan('admissions.campaign.manage');
  const slug = useMe().activeInstitution?.slug;
  const toast = useToast();
  const { data, error, loading, reload } = useApi<CampaignDetail>(`/admission-campaigns/${id}`);
  const [editing, setEditing] = useState(false);
  const [editingPrograms, setEditingPrograms] = useState(false);
  const [action, setAction] = useState<'publish' | 'close' | 'archive' | null>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  if (loading && !data) return <Loading />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  async function run() {
    if (!action) return;
    setActing(true);
    setActionError(null);
    const result = await apiFetch(`/admission-campaigns/${id}/${action}`, { method: 'POST' });
    setActing(false);
    if (!result.ok) return setActionError(result.error.message);
    toast.success('Campagne mise à jour.');
    setAction(null);
    reload();
  }

  async function admitted() {
    setDownloading(true);
    const result = await downloadFile(`/admission-campaigns/${id}/admitted.pdf`);
    setDownloading(false);
    if (!result.ok) toast.error(result.error.message);
  }

  const total = Object.values(data.countsByStatus).reduce((a, b) => a + (b ?? 0), 0);
  const labels = {
    publish: [
      'Publier la campagne',
      'Les candidats pourront déposer un dossier entre les dates prévues.',
    ],
    close: ['Clôturer la campagne', 'Plus aucun dossier ne pourra être commencé ni déposé.'],
    archive: [
      'Archiver la campagne',
      'La campagne ne sera plus modifiable. Les dossiers restent consultables.',
    ],
  } as const;

  return (
    <div className="space-y-6">
      <Card
        title={data.title}
        description={`${data.academicYearName} · ${
          data.closesOn
            ? `du ${frDate(data.opensOn)} au ${frDate(data.closesOn)}`
            : `admissions en continu depuis le ${frDate(data.opensOn)}`
        }`}
        actions={
          <>
            <Button
              variant="secondary"
              icon={<FileDown className="size-4" />}
              loading={downloading}
              onClick={() => void admitted()}
            >
              Liste des admis (PDF)
            </Button>
            {canManage && data.status !== 'archived' && (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Modifier
              </Button>
            )}
            {canManage && (data.status === 'draft' || data.status === 'closed') && (
              <Button icon={<Send className="size-4" />} onClick={() => setAction('publish')}>
                Publier
              </Button>
            )}
            {canManage && data.status === 'published' && (
              <Button
                variant="secondary"
                icon={<Square className="size-4" />}
                onClick={() => setAction('close')}
              >
                Clôturer
              </Button>
            )}
            {canManage && (data.status === 'draft' || data.status === 'closed') && (
              <Button
                variant="ghost"
                icon={<Archive className="size-4" />}
                onClick={() => setAction('archive')}
              >
                Archiver
              </Button>
            )}
          </>
        }
      >
        <div className="grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-muted">Statut</p>
            <CampaignStatusBadge status={data.status} open={data.isOpen} />
          </div>
          <div>
            <p className="text-muted">Frais de candidature</p>
            <p className="font-medium text-navy">
              {data.applicationFee === '0' ? 'Gratuit' : fcfa(data.applicationFee)}
            </p>
          </div>
          <div>
            <p className="text-muted">Dossiers déposés</p>
            <p className="font-medium text-navy">{data.applicationCount}</p>
          </div>
          <div>
            <p className="text-muted">Grille d’évaluation</p>
            <p className="font-medium text-navy">
              {data.criteria.length === 0
                ? 'Aucun critère'
                : data.criteria.map((c) => `${c.label} /${c.max}`).join(' · ')}
            </p>
          </div>
        </div>
        {data.conditions && (
          <div className="mt-4 rounded-lg bg-surface p-3 text-sm whitespace-pre-line text-navy">
            {data.conditions}
          </div>
        )}
        {data.status === 'published' && slug && (
          <p className="mt-4 text-sm text-muted">
            Page de candidature à communiquer :{' '}
            <a
              href={`/candidater/${slug}`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              {typeof window === 'undefined' ? '' : window.location.origin}/candidater/{slug}
            </a>
          </p>
        )}
      </Card>

      <Card
        title="Formations ouvertes"
        description="Les candidats choisissent une de ces formations. Le niveau d’entrée sert à l’inscription."
        actions={
          canManage &&
          data.status !== 'archived' && (
            <Button variant="secondary" onClick={() => setEditingPrograms(true)}>
              Modifier les formations
            </Button>
          )
        }
      >
        {data.programs.length === 0 ? (
          <EmptyState title="Aucune formation">
            Ajoutez au moins une formation avant de publier la campagne.
          </EmptyState>
        ) : (
          <Table>
            <THead>
              <Tr>
                <Th>Formation</Th>
                <Th>Niveau d’entrée</Th>
                <Th align="right">Places</Th>
              </Tr>
            </THead>
            <tbody>
              {data.programs.map((p) => (
                <Tr key={p.programId}>
                  <Td>{p.programName}</Td>
                  <Td>{p.levelName ?? 'Premier niveau'}</Td>
                  <Td align="right">{p.capacity ?? '—'}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card title="Dossiers par statut">
        {total === 0 ? (
          <p className="text-sm text-muted">Aucun dossier pour le moment.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {APPLICATION_STATUSES.filter((s) => data.countsByStatus[s]).map((s) => (
              <Link
                key={s}
                href={`/admissions?campagne=${id}&statut=${s}`}
                className="rounded-lg border border-line px-3 py-2 text-sm hover:border-primary"
              >
                <span className="text-muted">{APPLICATION_STATUS_LABELS[s]}</span>{' '}
                <span className="font-semibold text-navy">{data.countsByStatus[s]}</span>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={editing} onClose={() => setEditing(false)} title="Modifier la campagne" wide>
        {editing && (
          <CampaignForm
            campaign={data}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              reload();
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={editingPrograms}
        onClose={() => setEditingPrograms(false)}
        title="Formations ouvertes"
        wide
      >
        {editingPrograms && (
          <ProgramsEditor
            campaign={data}
            onCancel={() => setEditingPrograms(false)}
            onSaved={() => {
              setEditingPrograms(false);
              reload();
            }}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={action !== null}
        title={action ? labels[action][0] : ''}
        message={action ? labels[action][1] : ''}
        confirmLabel="Confirmer"
        loading={acting}
        error={actionError && <Alert tone="error">{actionError}</Alert>}
        onConfirm={() => void run()}
        onClose={() => {
          setAction(null);
          setActionError(null);
        }}
      />
    </div>
  );
}

function ProgramsEditor({
  campaign,
  onSaved,
  onCancel,
}: {
  campaign: CampaignDetail;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const options = useProgramOptions();
  const [rows, setRows] = useState(
    campaign.programs.map((p) => ({
      programId: p.programId,
      levelId: p.levelId ?? '',
      capacity: p.capacity === null ? '' : String(p.capacity),
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/admission-campaigns/${campaign.id}/programs`, {
      method: 'PUT',
      body: {
        programs: rows
          .filter((r) => r.programId)
          .map((r) => ({
            programId: r.programId,
            levelId: r.levelId || null,
            capacity: r.capacity ? Number(r.capacity) : null,
          })),
      },
    });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    toast.success('Formations enregistrées.');
    onSaved();
  }

  return (
    <div className="space-y-4">
      {rows.map((r, i) => {
        const program = options.find((o) => o.id === r.programId);
        return (
          <div
            key={i}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 border-b border-line pb-4 last:border-0 sm:grid-cols-[minmax(0,1fr)_10rem_6rem_auto] sm:border-0 sm:pb-0 max-sm:[&>*:nth-child(-n+2)]:col-span-2"
          >
            <SelectField
              label="Formation"
              value={r.programId}
              onChange={(e) =>
                setRows((all) =>
                  all.map((x, j) =>
                    j === i ? { ...x, programId: e.target.value, levelId: '' } : x,
                  ),
                )
              }
            >
              <option value="">Choisir…</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.degreeName})
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Niveau d’entrée"
              value={r.levelId}
              onChange={(e) =>
                setRows((all) =>
                  all.map((x, j) => (j === i ? { ...x, levelId: e.target.value } : x)),
                )
              }
            >
              <option value="">Premier niveau</option>
              {program?.levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </SelectField>
            <Field
              label="Places"
              inputMode="numeric"
              value={r.capacity}
              onChange={(e) =>
                setRows((all) =>
                  all.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)),
                )
              }
            />
            <Button
              type="button"
              variant="ghost"
              aria-label="Retirer"
              icon={<Trash2 className="size-4" />}
              onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
            />
          </div>
        );
      })}
      <Button
        variant="secondary"
        size="sm"
        icon={<Plus className="size-4" />}
        onClick={() => setRows((all) => [...all, { programId: '', levelId: '', capacity: '' }])}
      >
        Ajouter une formation
      </Button>
      {error && <Alert tone="error">{error.message}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Annuler
        </Button>
        <Button loading={saving} onClick={() => void save()}>
          Enregistrer
        </Button>
      </div>
    </div>
  );
}

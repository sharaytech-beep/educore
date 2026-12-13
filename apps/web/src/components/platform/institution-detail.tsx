'use client';

import type {
  PlanDto,
  PlatformInstitutionDetail,
  PlatformInstitutionModuleDto,
  SubscriptionDto,
  SubscriptionPaymentDto,
  SubscriptionStatus,
} from '@educore/validation';
import {
  SUBSCRIPTION_PAYMENT_METHOD_LABELS,
  SUBSCRIPTION_PAYMENT_METHODS,
  SUBSCRIPTION_STATUS_LABELS,
  SUBSCRIPTION_STATUSES,
} from '@educore/validation';
import { Ban, Blocks, KeyRound, Mail, Pencil, Play, Plus, ReceiptText, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DateDisplay, MoneyDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

const today = () => new Date().toISOString().slice(0, 10);

/** Fiche d'un établissement client dans la console du Super Admin (module 19). */
export function PlatformInstitutionView({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<PlatformInstitutionDetail>(
    `/platform/institutions/${id}`,
  );
  const [dialog, setDialog] = useState<
    'rename' | 'suspend' | 'reactivate' | 'invite' | 'subscribe' | 'access' | null
  >(null);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;

  const close = () => setDialog(null);
  const done = () => {
    setDialog(null);
    reload();
  };

  return (
    <div className="space-y-6">
      <Card
        title={data.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {data.status === 'active' ? (
              <Badge tone="success">Actif</Badge>
            ) : (
              <Badge tone="danger">Suspendu</Badge>
            )}
            <span>
              {data.slug} · créé le <DateDisplay value={data.createdAt} />
            </span>
            <Link href="/admin-plateforme" className="text-primary hover:underline">
              ← Tous les établissements
            </Link>
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Pencil className="size-3.5" />}
              onClick={() => setDialog('rename')}
            >
              Renommer
            </Button>
            {data.status === 'active' ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<KeyRound className="size-3.5" />}
                  onClick={() => setDialog('access')}
                >
                  Accès exceptionnel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Ban className="size-3.5" />}
                  onClick={() => setDialog('suspend')}
                >
                  Suspendre
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                icon={<Play className="size-3.5" />}
                onClick={() => setDialog('reactivate')}
              >
                Réactiver
              </Button>
            )}
          </div>
        }
      >
        <Usage detail={data} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card
            title="Abonnements"
            description="Un seul abonnement en cours (essai ou actif). Les paiements s’annulent avec un motif, jamais supprimés."
            actions={
              <Button
                size="sm"
                icon={<Plus className="size-3.5" />}
                onClick={() => setDialog('subscribe')}
              >
                Nouvel abonnement
              </Button>
            }
          >
            {data.subscriptions.length === 0 ? (
              <EmptyState title="Sans abonnement">
                L’établissement utilise tous les modules, sans limite.
              </EmptyState>
            ) : (
              <div className="space-y-4">
                {data.subscriptions.map((s) => (
                  <SubscriptionBlock
                    key={s.id}
                    institutionId={id}
                    subscription={s}
                    modules={data.modules}
                    onChanged={reload}
                  />
                ))}
              </div>
            )}
          </Card>
          <ModulesCard institutionId={id} modules={data.modules} onChanged={reload} />
        </div>

        <Card
          title="Direction"
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon={<Mail className="size-3.5" />}
              onClick={() => setDialog('invite')}
            >
              Inviter
            </Button>
          }
        >
          {data.directors.length === 0 ? (
            <p className="text-sm text-muted">Aucun directeur pour le moment.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.directors.map((d) => (
                <li key={d.email} className="py-2.5">
                  <p className="font-medium text-navy">{d.name || d.email}</p>
                  <p className="text-sm text-muted">
                    {d.email} ·{' '}
                    {d.status === 'invited'
                      ? 'invitation en attente'
                      : d.status === 'active'
                        ? 'actif'
                        : d.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ReasonDialog
        open={dialog === 'suspend'}
        title={`Suspendre « ${data.name} »`}
        message="Plus personne ne pourra entrer dans l’établissement. Aucune donnée n’est supprimée : la réactivation rend l’accès à l’identique."
        confirmLabel="Suspendre"
        path={`/platform/institutions/${id}/suspend`}
        success="Établissement suspendu."
        onClose={close}
        onDone={done}
      />
      <SimpleAction
        open={dialog === 'reactivate'}
        title={`Réactiver « ${data.name} »`}
        message="Les utilisateurs de l’établissement retrouvent leur accès."
        confirmLabel="Réactiver"
        path={`/platform/institutions/${id}/reactivate`}
        success="Établissement réactivé."
        onClose={close}
        onDone={done}
      />
      <TextDialog
        open={dialog === 'rename'}
        title="Renommer l’établissement"
        label="Nom *"
        field="name"
        initial={data.name}
        method="PATCH"
        path={`/platform/institutions/${id}`}
        success="Nom enregistré."
        onClose={close}
        onDone={done}
      />
      <TextDialog
        open={dialog === 'invite'}
        title="Inviter un directeur"
        label="E-mail *"
        field="email"
        type="email"
        initial=""
        method="POST"
        path={`/platform/institutions/${id}/director-invitations`}
        success="Invitation envoyée."
        hint="Il reçoit un lien pour créer son compte de Directeur général."
        onClose={close}
        onDone={done}
      />
      <SubscribeDialog
        open={dialog === 'subscribe'}
        institutionId={id}
        onClose={close}
        onDone={done}
      />
      <ExceptionalAccessDialog
        open={dialog === 'access'}
        institutionId={id}
        institutionName={data.name}
        onClose={close}
      />
    </div>
  );
}

function Usage({ detail }: { detail: PlatformInstitutionDetail }) {
  const l = detail.limits;
  const rows: Array<[string, number, number | null, string]> = [
    ['Étudiants', detail.usage.students, l?.maxStudents ?? null, ''],
    ['Utilisateurs', detail.usage.users, l?.maxUsers ?? null, ''],
    ['Campus', detail.usage.campuses, l?.maxCampuses ?? null, ''],
    ['Stockage', detail.usage.storageMb, l?.maxStorageMb ?? null, ' Mo'],
  ];
  return (
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {rows.map(([label, used, max, unit]) => {
        const ratio = max ? Math.min(1, used / max) : 0;
        return (
          <div key={label} className="rounded-lg border border-line p-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-semibold tabular-nums text-navy">
              {used.toLocaleString('fr-SN')}
              {unit}
              <span className="font-normal text-muted">
                {' '}
                / {max === null ? 'illimité' : `${max.toLocaleString('fr-SN')}${unit}`}
              </span>
            </dd>
            {max !== null && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
                <div
                  className={
                    ratio >= 0.9
                      ? 'h-full bg-danger'
                      : ratio >= 0.75
                        ? 'h-full bg-warning'
                        : 'h-full bg-primary'
                  }
                  style={{ width: `${Math.round(ratio * 100)}%` }}
                />
              </div>
            )}
          </div>
        );
      })}
    </dl>
  );
}

const STATUS_TONE: Record<SubscriptionStatus, 'success' | 'info' | 'warning' | 'neutral'> = {
  active: 'success',
  trial: 'info',
  expired: 'warning',
  cancelled: 'neutral',
};

function SubscriptionBlock({
  institutionId,
  subscription: s,
  modules,
  onChanged,
}: {
  institutionId: string;
  subscription: SubscriptionDto;
  modules: PlatformInstitutionModuleDto[];
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState<SubscriptionPaymentDto | null>(null);
  const names = new Map(modules.map((m) => [m.code, m.name]));
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-medium text-navy">
            {s.plan.name}
            <Badge tone={STATUS_TONE[s.status]}>{SUBSCRIPTION_STATUS_LABELS[s.status]}</Badge>
          </p>
          <p className="text-sm text-muted">
            Du <DateDisplay value={s.startsOn} />{' '}
            {s.endsOn ? (
              <>
                au <DateDisplay value={s.endsOn} />
              </>
            ) : (
              'sans date de fin'
            )}{' '}
            · payé <MoneyDisplay amount={s.paidTotal} />
          </p>
          {s.extraModules.length > 0 && (
            <p className="text-sm text-muted">
              À la carte : {s.extraModules.map((c) => names.get(c) ?? c).join(', ')}
            </p>
          )}
          {s.notes && <p className="mt-1 text-sm text-navy">{s.notes}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            Modifier
          </Button>
          <Button
            size="sm"
            icon={<ReceiptText className="size-3.5" />}
            onClick={() => setPaying(true)}
          >
            Paiement
          </Button>
        </div>
      </div>

      {s.payments.length > 0 && (
        <div className="mt-3">
          <Table>
            <THead>
              <tr>
                <Th>Référence</Th>
                <Th>Date</Th>
                <Th>Moyen</Th>
                <Th>Période</Th>
                <Th align="right">Montant</Th>
                <Th />
              </tr>
            </THead>
            <tbody>
              {s.payments.map((p) => (
                <Tr key={p.id} muted={p.cancelledAt !== null}>
                  <Td>
                    <span className="font-mono text-xs">{p.reference}</span>
                    {p.externalRef && <p className="text-xs text-muted">{p.externalRef}</p>}
                  </Td>
                  <Td>
                    <DateDisplay value={p.paidOn} />
                  </Td>
                  <Td>
                    {SUBSCRIPTION_PAYMENT_METHOD_LABELS[
                      p.method as keyof typeof SUBSCRIPTION_PAYMENT_METHOD_LABELS
                    ] ?? p.method}
                  </Td>
                  <Td>
                    {p.periodStart ? (
                      <>
                        <DateDisplay value={p.periodStart} /> → <DateDisplay value={p.periodEnd} />
                      </>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td align="right">
                    <span className={p.cancelledAt ? 'line-through' : undefined}>
                      <MoneyDisplay amount={p.amount} />
                    </span>
                    {p.cancelReason && (
                      <p className="text-xs text-danger">Annulé : {p.cancelReason}</p>
                    )}
                  </Td>
                  <Td align="right">
                    {!p.cancelledAt && (
                      <Button variant="subtle" size="sm" onClick={() => setCancelling(p)}>
                        Annuler
                      </Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}

      <EditSubscriptionDialog
        open={editing}
        institutionId={institutionId}
        subscription={s}
        modules={modules}
        onClose={() => setEditing(false)}
        onDone={() => {
          setEditing(false);
          onChanged();
        }}
      />
      <PaymentDialog
        open={paying}
        path={`/platform/institutions/${institutionId}/subscriptions/${s.id}/payments`}
        onClose={() => setPaying(false)}
        onDone={() => {
          setPaying(false);
          onChanged();
        }}
      />
      <ReasonDialog
        open={cancelling !== null}
        title={`Annuler le paiement ${cancelling?.reference ?? ''}`}
        message="Le paiement reste visible, barré, avec le motif d’annulation."
        confirmLabel="Annuler le paiement"
        path={`/platform/institutions/${institutionId}/subscription-payments/${cancelling?.id ?? ''}/cancel`}
        success="Paiement annulé."
        onClose={() => setCancelling(null)}
        onDone={() => {
          setCancelling(null);
          onChanged();
        }}
      />
    </div>
  );
}

function ModulesCard({
  institutionId,
  modules,
  onChanged,
}: {
  institutionId: string;
  modules: PlatformInstitutionModuleDto[];
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<PlatformInstitutionModuleDto | null>(null);
  const toast = useToast();
  const names = new Map(modules.map((m) => [m.code, m.name]));

  async function apply(m: PlatformInstitutionModuleDto, enabled: boolean) {
    setBusy(m.code);
    const result = await apiFetch(`/platform/institutions/${institutionId}/modules/${m.code}`, {
      method: 'PATCH',
      body: { enabled },
    });
    setBusy(null);
    setPending(null);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success(`${m.name} ${enabled ? 'activé' : 'désactivé'}.`);
    onChanged();
  }

  return (
    <Card
      title="Modules de l’établissement"
      description="Désactiver un module le ferme sans supprimer ses données ; la réactivation les retrouve intactes."
    >
      <ul className="divide-y divide-line">
        {modules.map((m) => (
          <li key={m.code} className="flex items-start gap-4 py-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-light text-primary">
              {m.status === 'maintenance' ? (
                <Wrench className="size-4" />
              ) : (
                <Blocks className="size-4" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-navy">{m.name}</p>
                {m.status === 'maintenance' && <Badge tone="warning">En maintenance</Badge>}
                {m.inPlan === false && <Badge tone="danger">Hors offre</Badge>}
                {!m.enabled && <Badge>Désactivé</Badge>}
              </div>
              {m.dependencies.length > 0 && (
                <p className="text-xs text-muted">
                  Nécessite : {m.dependencies.map((d) => names.get(d) ?? d).join(', ')}
                </p>
              )}
            </div>
            <Switch
              checked={m.enabled}
              label={`${m.enabled ? 'Désactiver' : 'Activer'} ${m.name}`}
              disabled={busy !== null}
              onChange={(enabled) => (enabled ? void apply(m, true) : setPending(m))}
            />
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        title={`Désactiver « ${pending?.name ?? ''} »`}
        message="Le module disparaîtra du menu de l’établissement. Ses données sont conservées."
        confirmLabel="Désactiver"
        danger
        loading={busy !== null}
        onConfirm={() => pending && void apply(pending, false)}
        onClose={() => setPending(null)}
      />
    </Card>
  );
}

// ─── Fenêtres ────────────────────────────────────────────────────────────────────────────────────

function FormDialog({
  open,
  title,
  onClose,
  onSubmit,
  saving,
  error,
  submitLabel,
  wide,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  saving: boolean;
  error: ApiError | null;
  submitLabel: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} wide={wide}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <fieldset disabled={saving} className="space-y-4">
          {children}
        </fieldset>
        {error && (
          <Alert tone="error">
            {error.details ? 'Corrigez les champs signalés.' : error.message}
          </Alert>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Envoi d'un formulaire à l'API avec état d'envoi et erreurs. */
function useSubmit(onDone: () => void, success: string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const toast = useToast();
  async function send<T>(path: string, method: 'POST' | 'PATCH' | 'PUT', body: unknown) {
    setSaving(true);
    setError(null);
    const result = await apiFetch<T>(path, { method, body });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return null;
    }
    toast.success(success);
    onDone();
    return result.data;
  }
  return { saving, error, setError, send };
}

function ReasonDialog(props: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  path: string;
  success: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const { saving, error, setError, send } = useSubmit(() => {
    setReason('');
    props.onDone();
  }, props.success);
  return (
    <FormDialog
      open={props.open}
      title={props.title}
      onClose={() => {
        setError(null);
        props.onClose();
      }}
      onSubmit={() => void send(props.path, 'POST', { reason })}
      saving={saving}
      error={error}
      submitLabel={props.confirmLabel}
    >
      <p className="text-sm text-muted">{props.message}</p>
      <Field
        label="Motif *"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={fieldError(error, 'reason')}
      />
    </FormDialog>
  );
}

function SimpleAction(props: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  path: string;
  success: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { saving, error, send } = useSubmit(props.onDone, props.success);
  return (
    <ConfirmDialog
      open={props.open}
      title={props.title}
      message={props.message}
      confirmLabel={props.confirmLabel}
      loading={saving}
      error={error?.message}
      onConfirm={() => void send(props.path, 'POST', undefined)}
      onClose={props.onClose}
    />
  );
}

function TextDialog(props: {
  open: boolean;
  title: string;
  label: string;
  field: string;
  type?: string;
  hint?: string;
  initial: string;
  method: 'POST' | 'PATCH';
  path: string;
  success: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState(props.initial);
  const { saving, error, setError, send } = useSubmit(props.onDone, props.success);
  return (
    <FormDialog
      open={props.open}
      title={props.title}
      onClose={() => {
        setError(null);
        setValue(props.initial);
        props.onClose();
      }}
      onSubmit={() => void send(props.path, props.method, { [props.field]: value })}
      saving={saving}
      error={error}
      submitLabel="Enregistrer"
    >
      <Field
        label={props.label}
        type={props.type}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={fieldError(error, props.field)}
        hint={props.hint}
      />
    </FormDialog>
  );
}

function ModuleChecklist({
  modules,
  value,
  onChange,
  exclude = [],
}: {
  modules: Array<{ code: string; name: string }>;
  value: string[];
  onChange: (codes: string[]) => void;
  exclude?: string[];
}) {
  const set = new Set(value);
  return (
    <div className="grid max-h-56 gap-2 overflow-y-auto rounded-lg border border-line p-3 sm:grid-cols-2">
      {modules
        .filter((m) => !exclude.includes(m.code))
        .map((m) => (
          <CheckboxField
            key={m.code}
            label={m.name}
            checked={set.has(m.code)}
            onChange={(on) => onChange(on ? [...value, m.code] : value.filter((c) => c !== m.code))}
          />
        ))}
    </div>
  );
}

function SubscribeDialog({
  open,
  institutionId,
  onClose,
  onDone,
}: {
  open: boolean;
  institutionId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const plans = useApi<PlanDto[]>(open ? '/platform/plans' : null);
  const [form, setForm] = useState({
    planId: '',
    status: 'active',
    startsOn: today(),
    endsOn: '',
    notes: '',
  });
  const { saving, error, setError, send } = useSubmit(onDone, 'Abonnement enregistré.');
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <FormDialog
      open={open}
      title="Nouvel abonnement"
      onClose={() => {
        setError(null);
        onClose();
      }}
      onSubmit={() =>
        void send(`/platform/institutions/${institutionId}/subscriptions`, 'POST', {
          ...form,
          endsOn: form.endsOn || null,
          notes: form.notes || null,
        })
      }
      saving={saving}
      error={error}
      submitLabel="Enregistrer"
    >
      <SelectField
        label="Offre *"
        value={form.planId}
        onChange={(e) => set('planId', e.target.value)}
        error={fieldError(error, 'planId')}
      >
        <option value="">Choisir…</option>
        {plans.data
          ?.filter((p) => p.isActive)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </SelectField>
      <SelectField
        label="Statut"
        value={form.status}
        onChange={(e) => set('status', e.target.value)}
      >
        <option value="active">Actif</option>
        <option value="trial">Essai</option>
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Début *"
          type="date"
          value={form.startsOn}
          onChange={(e) => set('startsOn', e.target.value)}
          error={fieldError(error, 'startsOn')}
        />
        <Field
          label="Fin"
          type="date"
          value={form.endsOn}
          onChange={(e) => set('endsOn', e.target.value)}
          error={fieldError(error, 'endsOn')}
        />
      </div>
      <Field label="Notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
    </FormDialog>
  );
}

function EditSubscriptionDialog({
  open,
  institutionId,
  subscription: s,
  modules,
  onClose,
  onDone,
}: {
  open: boolean;
  institutionId: string;
  subscription: SubscriptionDto;
  modules: PlatformInstitutionModuleDto[];
  onClose: () => void;
  onDone: () => void;
}) {
  const plans = useApi<PlanDto[]>(open ? '/platform/plans' : null);
  const included = plans.data?.find((p) => p.id === s.plan.id)?.modules ?? [];
  const [status, setStatus] = useState<SubscriptionStatus>(s.status);
  const [endsOn, setEndsOn] = useState(s.endsOn ?? '');
  const [extra, setExtra] = useState<string[]>(s.extraModules);
  const [notes, setNotes] = useState(s.notes ?? '');
  const { saving, error, setError, send } = useSubmit(onDone, 'Abonnement modifié.');
  return (
    <FormDialog
      open={open}
      wide
      title={`Abonnement ${s.plan.name}`}
      onClose={() => {
        setError(null);
        onClose();
      }}
      onSubmit={() =>
        void send(`/platform/institutions/${institutionId}/subscriptions/${s.id}`, 'PATCH', {
          status,
          endsOn: endsOn || null,
          extraModules: extra,
          notes: notes || null,
        })
      }
      saving={saving}
      error={error}
      submitLabel="Enregistrer"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Statut"
          value={status}
          onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
          error={fieldError(error, 'status')}
        >
          {SUBSCRIPTION_STATUSES.map((st) => (
            <option key={st} value={st}>
              {SUBSCRIPTION_STATUS_LABELS[st]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Fin"
          type="date"
          value={endsOn}
          onChange={(e) => setEndsOn(e.target.value)}
          error={fieldError(error, 'endsOn')}
        />
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-navy">Modules à la carte (en plus de l’offre)</p>
        <ModuleChecklist modules={modules} value={extra} onChange={setExtra} exclude={included} />
      </div>
      <Field label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
    </FormDialog>
  );
}

function PaymentDialog({
  open,
  path,
  onClose,
  onDone,
}: {
  open: boolean;
  path: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const empty = {
    amount: '',
    paidOn: today(),
    method: 'wave',
    externalRef: '',
    periodStart: '',
    periodEnd: '',
  };
  const [form, setForm] = useState(empty);
  const { saving, error, setError, send } = useSubmit(() => {
    setForm(empty);
    onDone();
  }, 'Paiement enregistré.');
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <FormDialog
      open={open}
      title="Paiement de l’abonnement"
      onClose={() => {
        setError(null);
        onClose();
      }}
      onSubmit={() =>
        void send(path, 'POST', {
          ...form,
          amount: form.amount.replace(/\s/g, ''),
          externalRef: form.externalRef || null,
          periodStart: form.periodStart || null,
          periodEnd: form.periodEnd || null,
        })
      }
      saving={saving}
      error={error}
      submitLabel="Enregistrer"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Montant (FCFA) *"
          inputMode="numeric"
          value={form.amount}
          onChange={(e) => set('amount', e.target.value)}
          error={fieldError(error, 'amount')}
        />
        <Field
          label="Date *"
          type="date"
          value={form.paidOn}
          onChange={(e) => set('paidOn', e.target.value)}
          error={fieldError(error, 'paidOn')}
        />
        <SelectField
          label="Moyen *"
          value={form.method}
          onChange={(e) => set('method', e.target.value)}
        >
          {SUBSCRIPTION_PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {SUBSCRIPTION_PAYMENT_METHOD_LABELS[m]}
            </option>
          ))}
        </SelectField>
        <Field
          label="Référence de la transaction"
          value={form.externalRef}
          onChange={(e) => set('externalRef', e.target.value)}
        />
        <Field
          label="Période du"
          type="date"
          value={form.periodStart}
          onChange={(e) => set('periodStart', e.target.value)}
        />
        <Field
          label="au"
          type="date"
          value={form.periodEnd}
          onChange={(e) => set('periodEnd', e.target.value)}
          error={fieldError(error, 'periodEnd')}
        />
      </div>
    </FormDialog>
  );
}

function ExceptionalAccessDialog({
  open,
  institutionId,
  institutionName,
  onClose,
}: {
  open: boolean;
  institutionId: string;
  institutionName: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState('60');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const router = useRouter();

  async function submit() {
    setSaving(true);
    setError(null);
    const grant = await apiFetch('/platform/exceptional-access', {
      body: { institutionId, reason, durationMinutes: duration },
    });
    if (!grant.ok) {
      setSaving(false);
      setError(grant.error);
      return;
    }
    const select = await apiFetch('/auth/institution', { body: { institutionId } });
    setSaving(false);
    if (!select.ok) {
      setError(select.error);
      return;
    }
    router.push('/');
    router.refresh();
  }

  return (
    <FormDialog
      open={open}
      title={`Accès exceptionnel à « ${institutionName} »`}
      onClose={() => {
        setError(null);
        onClose();
      }}
      onSubmit={() => void submit()}
      saving={saving}
      error={error}
      submitLabel="Ouvrir l’accès"
    >
      <Alert tone="warning">
        Lecture seule, limitée dans le temps. La direction de l’établissement est prévenue par
        e-mail, voit le motif et peut révoquer l’accès à tout moment.
      </Alert>
      <Field
        label="Motif *"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        error={fieldError(error, 'reason')}
        hint="Ex. ticket d’assistance n° 42 : erreur sur un relevé."
      />
      <SelectField
        label="Durée"
        value={duration}
        onChange={(e) => setDuration(e.target.value)}
        error={fieldError(error, 'durationMinutes')}
      >
        <option value="30">30 minutes</option>
        <option value="60">1 heure</option>
        <option value="120">2 heures</option>
        <option value="240">4 heures</option>
        <option value="480">8 heures</option>
      </SelectField>
    </FormDialog>
  );
}

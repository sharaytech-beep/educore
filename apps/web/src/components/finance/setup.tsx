'use client';

import {
  FEE_CATEGORIES,
  FEE_CATEGORY_LABELS,
  THIRD_PARTY_KINDS,
  THIRD_PARTY_KIND_LABELS,
  type FeeCategory,
  type FeeTypeDto,
  type FinanceSettingsDto,
  type ThirdPartyDto,
} from '@educore/validation';
import { Building, Pencil, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { LabeledSwitch } from '@/components/ui/switch';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { PaymentMethods } from './payment-methods';
import { parseFcfa } from './shared';

// ─── Tiers payeurs ─────────────────────────────────────────────────────────────

export function ThirdPartiesList() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<ThirdPartyDto[]>('/finance/third-parties');
  const [editing, setEditing] = useState<ThirdPartyDto | 'new' | null>(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  const rows = data ?? [];
  return (
    <Card
      title="Tiers payeurs"
      description="Entreprises et organismes qui prennent en charge tout ou partie des frais d’étudiants."
      actions={
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" />
          Nouveau tiers payeur
        </Button>
      }
    >
      {rows.length === 0 ? (
        <EmptyState icon={<Building className="size-5" />} title="Aucun tiers payeur">
          Une prise en charge (remise « tiers payeur ») facture le montant pris en charge à
          l’organisme.
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Nom</Th>
              <Th>Type</Th>
              <Th>Contact</Th>
              <Th />
            </Tr>
          </THead>
          <tbody>
            {rows.map((t) => (
              <Tr key={t.id}>
                <Td>
                  <span className="font-medium text-navy">{t.name}</span>
                  {t.archived && (
                    <span className="ml-2">
                      <Badge>Archivé</Badge>
                    </span>
                  )}
                </Td>
                <Td>{THIRD_PARTY_KIND_LABELS[t.kind]}</Td>
                <Td className="text-muted">
                  {[t.contactName, t.phone, t.email].filter(Boolean).join(' · ') || '—'}
                </Td>
                <Td align="right">
                  <Button
                    size="sm"
                    variant="subtle"
                    aria-label="Modifier"
                    onClick={() => setEditing(t)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <ThirdPartyDialog
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.success('Tiers payeur enregistré.');
            reload();
          }}
        />
      )}
    </Card>
  );
}

function ThirdPartyDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial: ThirdPartyDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    kind: initial?.kind ?? 'company',
    contactName: initial?.contactName ?? '',
    email: initial?.email ?? '',
    phone: initial?.phone ?? '',
    address: initial?.address ?? '',
    archived: initial?.archived ?? false,
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(
      initial ? `/finance/third-parties/${initial.id}` : '/finance/third-parties',
      { method: initial ? 'PUT' : 'POST', body: form },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={initial ? 'Modifier le tiers payeur' : 'Nouveau tiers payeur'}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Nom *"
          value={form.name}
          onChange={(e) => set({ name: e.target.value })}
          error={fieldError(error, 'name')}
        />
        <SelectField
          label="Type *"
          value={form.kind}
          onChange={(e) => set({ kind: e.target.value as typeof form.kind })}
        >
          {THIRD_PARTY_KINDS.map((k) => (
            <option key={k} value={k}>
              {THIRD_PARTY_KIND_LABELS[k]}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Contact"
            value={form.contactName}
            onChange={(e) => set({ contactName: e.target.value })}
          />
          <Field
            label="Téléphone"
            value={form.phone}
            onChange={(e) => set({ phone: e.target.value })}
          />
          <Field
            label="E-mail"
            type="email"
            value={form.email}
            onChange={(e) => set({ email: e.target.value })}
            error={fieldError(error, 'email')}
          />
          <Field
            label="Adresse"
            value={form.address}
            onChange={(e) => set({ address: e.target.value })}
          />
        </div>
        {initial && (
          <LabeledSwitch
            checked={form.archived}
            onChange={(v) => set({ archived: v })}
            label="Archivé"
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

// ─── Réglages ──────────────────────────────────────────────────────────────────

export function FinanceSettingsForm() {
  const toast = useToast();
  const canManage = useCan('finance.fee_structure.manage');
  const { data, error, loading, reload, mutate } = useApi<FinanceSettingsDto>('/finance/settings');
  const [form, setForm] = useState<{
    threshold: string;
    autoInvoice: boolean;
    autoIssue: boolean;
    categories: string[];
    newCategory: string;
    paymentTermDays: string;
    invoiceFooter: string;
    remindersEnabled: boolean;
    reminderDays: string;
    receiptFooter: string;
  } | null>(null);
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data && !form) {
      setForm({
        threshold: String(data.discountApprovalThreshold),
        autoInvoice: data.autoInvoice,
        autoIssue: data.autoIssue,
        categories: data.studentCategories,
        newCategory: '',
        paymentTermDays: String(data.paymentTermDays),
        invoiceFooter: data.invoiceFooter ?? '',
        remindersEnabled: data.remindersEnabled,
        reminderDays: data.reminderDays.join(', '),
        receiptFooter: data.receiptFooter ?? '',
      });
    }
  }, [data, form]);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!form) return null;
  const set = (patch: Partial<typeof form>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function save() {
    if (!form) return;
    setBusy(true);
    setSaveError(null);
    const result = await apiFetch<FinanceSettingsDto>('/finance/settings', {
      method: 'PUT',
      body: {
        discountApprovalThreshold: parseFcfa(form.threshold),
        autoInvoice: form.autoInvoice,
        autoIssue: form.autoIssue,
        studentCategories: form.categories,
        paymentTermDays: Number(form.paymentTermDays),
        invoiceFooter: form.invoiceFooter || null,
        remindersEnabled: form.remindersEnabled,
        reminderDays: form.reminderDays
          .split(/[\s,;]+/)
          .filter(Boolean)
          .map(Number),
        receiptFooter: form.receiptFooter || null,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    mutate(result.data);
    toast.success('Réglages financiers enregistrés.');
  }

  return (
    <div className="space-y-6">
      <Card title="Facturation et remises">
        <form
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="space-y-3">
            <LabeledSwitch
              checked={form.autoInvoice}
              onChange={(v) => set({ autoInvoice: v })}
              label="Facturer automatiquement à l’inscription (selon la grille applicable)"
              disabled={!canManage}
            />
            <LabeledSwitch
              checked={form.autoIssue}
              onChange={(v) => set({ autoIssue: v })}
              label="Émettre aussitôt la facture automatique (sinon : brouillon à vérifier)"
              disabled={!canManage || !form.autoInvoice}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Seuil de validation des remises (FCFA)"
              inputMode="numeric"
              value={form.threshold}
              onChange={(e) => set({ threshold: e.target.value })}
              error={fieldError(saveError, 'discountApprovalThreshold')}
              hint="À partir de ce montant, une remise est validée par un second responsable."
              disabled={!canManage}
            />
            <Field
              label="Délai de paiement d’une facture manuelle (jours)"
              type="number"
              min={0}
              max={365}
              value={form.paymentTermDays}
              onChange={(e) => set({ paymentTermDays: e.target.value })}
              error={fieldError(saveError, 'paymentTermDays')}
              disabled={!canManage}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-navy">
              Catégories d’étudiants (tarifs différenciés)
            </p>
            <div className="flex flex-wrap gap-2">
              {form.categories.length === 0 && (
                <span className="text-sm text-muted">Aucune catégorie.</span>
              )}
              {form.categories.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 rounded-full bg-primary-light px-3 py-1 text-sm text-primary"
                >
                  {c}
                  {canManage && (
                    <button
                      type="button"
                      aria-label={`Retirer ${c}`}
                      onClick={() => set({ categories: form.categories.filter((x) => x !== c) })}
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {canManage && (
              <div className="flex max-w-md items-end gap-2">
                <div className="flex-1">
                  <Field
                    label="Nouvelle catégorie"
                    value={form.newCategory}
                    onChange={(e) => set({ newCategory: e.target.value })}
                    placeholder="Ex. Étudiant étranger"
                    error={fieldError(saveError, 'studentCategories')}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!form.newCategory.trim()}
                  onClick={() =>
                    set({
                      categories: [...form.categories, form.newCategory.trim()],
                      newCategory: '',
                    })
                  }
                >
                  Ajouter
                </Button>
              </div>
            )}
          </div>
          <Field
            label="Mention en pied de facture"
            value={form.invoiceFooter}
            onChange={(e) => set({ invoiceFooter: e.target.value })}
            placeholder="Coordonnées bancaires, conditions de paiement…"
            error={fieldError(saveError, 'invoiceFooter')}
            disabled={!canManage}
          />
          <div className="space-y-3 border-t border-line pt-4">
            <p className="text-sm font-semibold text-navy">Paiements et relances</p>
            <LabeledSwitch
              checked={form.remindersEnabled}
              onChange={(v) => set({ remindersEnabled: v })}
              label="Relancer automatiquement les échéances impayées (notification et e-mail)"
              disabled={!canManage}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Paliers de relance (jours de retard)"
                value={form.reminderDays}
                onChange={(e) => set({ reminderDays: e.target.value })}
                error={fieldError(saveError, 'reminderDays')}
                hint="Ex. 7, 30 : une relance à J+7 puis à J+30 après la date limite."
                disabled={!canManage || !form.remindersEnabled}
              />
              <Field
                label="Mention en pied de reçu"
                value={form.receiptFooter}
                onChange={(e) => set({ receiptFooter: e.target.value })}
                error={fieldError(saveError, 'receiptFooter')}
                placeholder="Ex. Aucun remboursement après le début des cours."
                disabled={!canManage}
              />
            </div>
          </div>
          {saveError && <Alert tone="error">{saveError.message}</Alert>}
          {canManage && (
            <div className="flex justify-end">
              <Button type="submit" loading={busy}>
                Enregistrer
              </Button>
            </div>
          )}
        </form>
      </Card>
      <FeeTypes />
      <PaymentMethods />
    </div>
  );
}

function FeeTypes() {
  const toast = useToast();
  const canManage = useCan('finance.fee_structure.manage');
  const { data, error, loading, reload } = useApi<FeeTypeDto[]>('/finance/fee-types');
  const [editing, setEditing] = useState<FeeTypeDto | 'new' | null>(null);
  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  return (
    <Card
      title="Types de frais"
      description="Les types usuels sont fournis ; ajoutez ceux propres à l’établissement."
      actions={
        canManage && (
          <Button variant="secondary" onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nouveau type
          </Button>
        )
      }
    >
      <Table>
        <THead>
          <Tr>
            <Th>Nom</Th>
            <Th>Catégorie</Th>
            <Th>Code</Th>
            <Th />
          </Tr>
        </THead>
        <tbody>
          {(data ?? []).map((t) => (
            <Tr key={t.id}>
              <Td className="font-medium text-navy">
                {t.name}
                {t.archived && (
                  <span className="ml-2">
                    <Badge>Archivé</Badge>
                  </span>
                )}
              </Td>
              <Td>{FEE_CATEGORY_LABELS[t.category]}</Td>
              <Td className="font-mono text-xs text-muted">{t.code}</Td>
              <Td align="right">
                {canManage && (
                  <Button
                    size="sm"
                    variant="subtle"
                    aria-label="Modifier"
                    onClick={() => setEditing(t)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      {editing && (
        <FeeTypeDialog
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            toast.success('Type de frais enregistré.');
            reload();
          }}
        />
      )}
    </Card>
  );
}

function FeeTypeDialog({
  initial,
  onClose,
  onSaved,
}: {
  initial: FeeTypeDto | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<FeeCategory>(initial?.category ?? 'other');
  const [archived, setArchived] = useState(initial?.archived ?? false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch(
      initial ? `/finance/fee-types/${initial.id}` : '/finance/fee-types',
      {
        method: initial ? 'PATCH' : 'POST',
        body: initial ? { name, category, archived } : { name, category },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={initial ? 'Modifier le type de frais' : 'Nouveau type de frais'}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Nom *"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldError(error, 'name')}
        />
        <SelectField
          label="Catégorie *"
          value={category}
          onChange={(e) => setCategory(e.target.value as FeeCategory)}
          disabled={initial?.isSystem}
        >
          {FEE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {FEE_CATEGORY_LABELS[c]}
            </option>
          ))}
        </SelectField>
        {initial && (
          <LabeledSwitch
            checked={archived}
            onChange={setArchived}
            label="Archivé (ne s’utilise plus)"
          />
        )}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

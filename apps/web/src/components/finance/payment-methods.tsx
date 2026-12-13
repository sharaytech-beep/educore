'use client';

import {
  DECLARABLE_METHOD_KINDS,
  PAYMENT_METHOD_KIND_LABELS,
  type PaymentMethodDto,
  type PaymentProviderStatusDto,
} from '@educore/validation';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField } from '@/components/ui/select';
import { Card, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Modes de paiement : les modes système (espèces, virement, chèque, Wave, Orange Money, Free Money) se
 * renomment ou se désactivent ; d'autres modes peuvent être ajoutés. État des paiements en ligne.
 */
export function PaymentMethods() {
  const canManage = useCan('finance.fee_structure.manage');
  const { data, error, loading, reload, mutate } = useApi<PaymentMethodDto[]>(
    '/finance/payment-methods',
  );
  const providers = useApi<PaymentProviderStatusDto[]>('/finance/payment-methods/providers').data;
  const [editing, setEditing] = useState<PaymentMethodDto | 'new' | null>(null);
  return (
    <Card
      title="Modes de paiement"
      description="Proposés à la saisie d’un paiement. La référence peut être rendue obligatoire (n° de chèque, de transaction…)."
      actions={
        canManage && (
          <Button size="sm" onClick={() => setEditing('new')}>
            <Plus className="size-4" />
            Nouveau mode
          </Button>
        )
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Mode</Th>
              <Th>Type</Th>
              <Th>Référence</Th>
              <Th>Statut</Th>
              {canManage && (
                <Th align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
            </Tr>
          </THead>
          <tbody>
            {(data ?? []).map((m) => (
              <Tr key={m.id}>
                <Td className="font-medium text-navy">
                  {m.label}
                  {m.instructions && (
                    <p className="max-w-md text-xs font-normal text-muted">{m.instructions}</p>
                  )}
                </Td>
                <Td>{PAYMENT_METHOD_KIND_LABELS[m.kind]}</Td>
                <Td>{m.requiresReference ? 'Obligatoire' : 'Facultative'}</Td>
                <Td>
                  <Badge tone={m.active ? 'success' : 'neutral'}>
                    {m.active ? 'Actif' : 'Désactivé'}
                  </Badge>
                </Td>
                {canManage && (
                  <Td align="right">
                    <Button
                      size="sm"
                      variant="subtle"
                      aria-label={`Modifier ${m.label}`}
                      onClick={() => setEditing(m)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      {providers && (
        <div className="mt-5 space-y-2 border-t border-line pt-4">
          <p className="text-sm font-semibold text-navy">Paiement en ligne</p>
          <ul className="space-y-2">
            {providers.map((p) => (
              <li key={p.provider} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-28 text-navy">{p.label}</span>
                <Badge tone={p.available ? 'success' : 'neutral'}>
                  {p.available ? 'Disponible' : 'Indisponible'}
                </Badge>
                {p.reason && <span className="text-muted">{p.reason}</span>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            Les clés marchandes se configurent sur le serveur (fichier d’environnement), jamais dans
            l’interface.
          </p>
        </div>
      )}

      {editing && (
        <MethodDialog
          method={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(rows) => {
            mutate(rows);
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

function MethodDialog({
  method,
  onClose,
  onSaved,
}: {
  method: PaymentMethodDto | null;
  onClose: () => void;
  onSaved: (rows: PaymentMethodDto[]) => void;
}) {
  const toast = useToast();
  const [label, setLabel] = useState(method?.label ?? '');
  const [requiresReference, setRequiresReference] = useState(method?.requiresReference ?? false);
  const [active, setActive] = useState(method?.active ?? true);
  const [instructions, setInstructions] = useState(method?.instructions ?? '');
  const mobileMoney =
    method !== null && (DECLARABLE_METHOD_KINDS as readonly string[]).includes(method.kind);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<PaymentMethodDto[]>(
      method ? `/finance/payment-methods/${method.id}` : '/finance/payment-methods',
      {
        method: method ? 'PATCH' : 'POST',
        body: { label, requiresReference, active, instructions },
      },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(method ? 'Mode de paiement modifié.' : 'Mode de paiement ajouté.');
    onSaved(result.data);
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={method ? `Modifier « ${method.label} »` : 'Nouveau mode de paiement'}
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
          label="Libellé *"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          error={fieldError(error, 'label')}
          placeholder="Ex. Mandat postal"
        />
        <CheckboxField
          label="Référence obligatoire à la saisie"
          checked={requiresReference}
          onChange={setRequiresReference}
        />
        <CheckboxField label="Actif" checked={active} onChange={setActive} />
        <Field
          label={mobileMoney ? 'Consignes pour l’étudiant (numéro marchand…)' : 'Consignes'}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          error={fieldError(error, 'instructions')}
          placeholder={mobileMoney ? 'Ex. Payer au 77 000 00 00 au nom d’IUP-Santé' : undefined}
          hint={
            mobileMoney
              ? 'Montrées à l’étudiant quand il déclare un paiement avec sa capture d’écran.'
              : undefined
          }
        />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Fermer
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

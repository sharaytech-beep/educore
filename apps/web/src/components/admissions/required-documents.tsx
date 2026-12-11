'use client';

import {
  DOCUMENT_FORMATS,
  DOCUMENT_FORMAT_LABELS,
  type DocumentFormat,
  type RequiredDocumentDto,
} from '@educore/validation';
import { FileCheck2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField, SelectField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, THead, Td, Th, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { useProgramOptions } from './shared';

/** Pièces justificatives demandées aux candidats : communes à toutes les formations ou propres à l'une d'elles. */
export function RequiredDocuments() {
  const canManage = useCan('admissions.campaign.manage');
  const toast = useToast();
  const { data, error, loading, reload } = useApi<RequiredDocumentDto[]>('/required-documents');
  const [editing, setEditing] = useState<RequiredDocumentDto | 'new' | null>(null);
  const [removing, setRemoving] = useState<RequiredDocumentDto | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const result = await apiFetch(`/required-documents/${removing.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('Pièce retirée.');
    setRemoving(null);
    reload();
  }

  return (
    <Card
      title="Pièces exigées"
      description="Le candidat doit fournir chaque pièce obligatoire avant de déposer son dossier. Le format et la taille sont vérifiés à l’envoi."
      actions={
        canManage && (
          <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
            Nouvelle pièce
          </Button>
        )
      }
    >
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucune pièce exigée" icon={<FileCheck2 className="size-5" />}>
          Déclarez les pièces demandées (pièce d’identité, relevé du baccalauréat, photo…).
        </EmptyState>
      ) : (
        <Table>
          <THead>
            <Tr>
              <Th>Code</Th>
              <Th>Pièce</Th>
              <Th>Formation</Th>
              <Th>Formats</Th>
              <Th align="right">Taille max.</Th>
              <Th>Obligatoire</Th>
              {canManage && <Th />}
            </Tr>
          </THead>
          <tbody>
            {data.map((d) => (
              <Tr key={d.id}>
                <Td>
                  <span className="font-medium text-navy">{d.code}</span>
                </Td>
                <Td>
                  {d.label}
                  {d.description && <p className="text-xs text-muted">{d.description}</p>}
                </Td>
                <Td>{d.programName ?? 'Toutes'}</Td>
                <Td>{d.acceptedFormats.map((f) => DOCUMENT_FORMAT_LABELS[f]).join(', ')}</Td>
                <Td align="right">{d.maxSizeMb} Mo</Td>
                <Td>
                  {d.isRequired ? <Badge tone="info">Oui</Badge> : <Badge>Facultative</Badge>}
                </Td>
                {canManage && (
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Modifier ${d.label}`}
                        icon={<Pencil className="size-4" />}
                        onClick={() => setEditing(d)}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Retirer ${d.label}`}
                        icon={<Trash2 className="size-4" />}
                        onClick={() => setRemoving(d)}
                      />
                    </div>
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouvelle pièce exigée' : 'Modifier la pièce'}
        wide
      >
        {editing !== null && (
          <DocumentForm
            key={editing === 'new' ? 'new' : editing.id}
            document={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        title="Retirer cette pièce ?"
        message="Elle ne sera plus demandée aux nouveaux candidats. Les pièces déjà déposées restent dans les dossiers."
        confirmLabel="Retirer"
        danger
        loading={busy}
        onConfirm={() => void remove()}
        onClose={() => setRemoving(null)}
      />
    </Card>
  );
}

function DocumentForm({
  document,
  onSaved,
  onCancel,
}: {
  document: RequiredDocumentDto | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const programs = useProgramOptions();
  const [form, setForm] = useState({
    programId: document?.programId ?? '',
    code: document?.code ?? '',
    label: document?.label ?? '',
    description: document?.description ?? '',
    maxSizeMb: String(document?.maxSizeMb ?? 5),
    isRequired: document?.isRequired ?? true,
  });
  const [formats, setFormats] = useState<DocumentFormat[]>(
    document?.acceptedFormats ?? ['pdf', 'jpeg', 'png'],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const body = {
      ...(document ? {} : { programId: form.programId || null }),
      code: form.code,
      label: form.label,
      description: form.description,
      maxSizeMb: Number(form.maxSizeMb),
      isRequired: form.isRequired,
      acceptedFormats: formats,
    };
    const result = await apiFetch(
      document ? `/required-documents/${document.id}` : '/required-documents',
      { method: document ? 'PATCH' : 'POST', body },
    );
    setSaving(false);
    if (!result.ok) return setError(result.error);
    toast.success('Pièce enregistrée.');
    onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Code *"
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          error={fieldError(error, 'code')}
          placeholder="CNI"
        />
        <SelectField
          label="Formation"
          value={form.programId}
          disabled={!!document}
          onChange={(e) => setForm({ ...form, programId: e.target.value })}
          hint={document ? 'Non modifiable.' : undefined}
        >
          <option value="">Toutes les formations</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <div className="sm:col-span-2">
          <Field
            label="Libellé *"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            error={fieldError(error, 'label')}
            placeholder="Pièce d’identité (CNI ou passeport)"
          />
        </div>
        <div className="sm:col-span-2">
          <Field
            label="Consigne pour le candidat"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            error={fieldError(error, 'description')}
          />
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-navy">Formats acceptés</legend>
          <div className="flex flex-wrap gap-4">
            {DOCUMENT_FORMATS.map((f) => (
              <CheckboxField
                key={f}
                label={DOCUMENT_FORMAT_LABELS[f]}
                checked={formats.includes(f)}
                onChange={(on) =>
                  setFormats((all) => (on ? [...all, f] : all.filter((x) => x !== f)))
                }
              />
            ))}
          </div>
          {fieldError(error, 'acceptedFormats') && (
            <p className="text-sm text-danger">{fieldError(error, 'acceptedFormats')}</p>
          )}
        </fieldset>
        <Field
          label="Taille maximale (Mo)"
          inputMode="numeric"
          value={form.maxSizeMb}
          onChange={(e) => setForm({ ...form, maxSizeMb: e.target.value })}
          error={fieldError(error, 'maxSizeMb')}
        />
        <CheckboxField
          label="Pièce obligatoire pour déposer le dossier"
          checked={form.isRequired}
          onChange={(v) => setForm({ ...form, isRequired: v })}
        />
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

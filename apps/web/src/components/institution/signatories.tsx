'use client';

import type { SignatoryDto } from '@educore/validation';
import { PenLine, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { CheckboxField } from '@/components/ui/select';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { apiFetch, apiUpload, fieldError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EntityForm } from './campuses';

/**
 * Signataires des documents officiels (attestations, relevés, reçus — module 08).
 * Signature et cachet : images chiffrées sur le serveur, visibles seulement des gestionnaires.
 */
export function Signatories() {
  const { data, error, loading, reload } = useApi<SignatoryDto[]>('/institution/signatories');
  const [editing, setEditing] = useState<SignatoryDto | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SignatoryDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    const result = await apiFetch(`/institution/signatories/${deleting.id}`, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) {
      setDeleteError(result.error.message);
      return;
    }
    setDeleting(null);
    reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Personnes habilitées à signer les documents officiels, avec leur signature et le cachet de
          l’établissement.
        </p>
        <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
          Nouveau signataire
        </Button>
      </div>
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !data || data.length === 0 ? (
        <EmptyState title="Aucun signataire" icon={<PenLine className="size-5" />}>
          Ajoutez par exemple le Directeur général et le Directeur des études.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((s) => (
            <Card key={s.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary-light text-sm font-semibold text-primary">
                    {s.fullName
                      .split(' ')
                      .map((w) => w.charAt(0))
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </span>
                  <div>
                    <p className="font-semibold text-navy">{s.fullName}</p>
                    <p className="text-sm text-muted">{s.title}</p>
                  </div>
                </div>
                {!s.isActive && <Badge>Inactif</Badge>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <ImageSlot
                  signatory={s}
                  kind="signature"
                  label="Signature"
                  url={s.signatureUrl}
                  onChange={reload}
                />
                <ImageSlot
                  signatory={s}
                  kind="stamp"
                  label="Cachet"
                  url={s.stampUrl}
                  onChange={reload}
                />
              </div>
              <div className="flex justify-end gap-3 text-sm">
                <button
                  type="button"
                  className="text-primary hover:underline"
                  onClick={() => setEditing(s)}
                >
                  Modifier
                </button>
                <button
                  type="button"
                  className="text-danger hover:underline"
                  onClick={() => setDeleting(s)}
                >
                  Supprimer
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Nouveau signataire' : 'Modifier le signataire'}
      >
        {editing !== null && (
          <EntityForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={
              editing === 'new'
                ? { fullName: '', title: '', qualification: '', isActive: true, sortOrder: 0 }
                : {
                    fullName: editing.fullName,
                    title: editing.title,
                    qualification: editing.qualification ?? '',
                    isActive: editing.isActive,
                    sortOrder: editing.sortOrder,
                  }
            }
            path={
              editing === 'new'
                ? '/institution/signatories'
                : `/institution/signatories/${editing.id}`
            }
            method={editing === 'new' ? 'POST' : 'PATCH'}
            transform={(f) => ({ ...f, sortOrder: Number(f.sortOrder) || 0 })}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
            render={(form, set, err) => (
              <div className="grid gap-4">
                <Field
                  label="Nom complet *"
                  value={form.fullName}
                  onChange={(e) => set('fullName', e.target.value)}
                  error={fieldError(err, 'fullName')}
                />
                <Field
                  label="Fonction *"
                  value={form.title}
                  placeholder="Le Directeur général"
                  onChange={(e) => set('title', e.target.value)}
                  error={fieldError(err, 'title')}
                  hint="Affichée au-dessus de la signature."
                />
                <Field
                  label="Qualité"
                  value={form.qualification}
                  placeholder="Professeur titulaire de santé publique"
                  onChange={(e) => set('qualification', e.target.value)}
                  error={fieldError(err, 'qualification')}
                  hint="Facultatif : affichée sous le nom."
                />
                <Field
                  label="Ordre d’affichage"
                  type="number"
                  min={0}
                  value={String(form.sortOrder)}
                  onChange={(e) => set('sortOrder', Number(e.target.value))}
                  error={fieldError(err, 'sortOrder')}
                />
                <CheckboxField
                  label="Actif (proposé sur les nouveaux documents)"
                  checked={form.isActive}
                  onChange={(v) => set('isActive', v)}
                />
              </div>
            )}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        title={`Supprimer « ${deleting?.fullName ?? ''} »`}
        message="Le signataire ne sera plus proposé. Les documents déjà émis restent inchangés."
        confirmLabel="Supprimer"
        danger
        loading={busy}
        error={deleteError && <Alert tone="error">{deleteError}</Alert>}
        onConfirm={() => void remove()}
        onClose={() => {
          setDeleting(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}

function ImageSlot({
  signatory,
  kind,
  label,
  url,
  onChange,
}: {
  signatory: SignatoryDto;
  kind: 'signature' | 'stamp';
  label: string;
  url: string | null;
  onChange: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/institution/signatories/${signatory.id}/${kind}`;

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const result = await apiUpload(path, file);
    setBusy(false);
    if (input.current) input.current.value = '';
    if (!result.ok) setError(result.error.message);
    else onChange();
  }

  async function remove() {
    setBusy(true);
    const result = await apiFetch(path, { method: 'DELETE' });
    setBusy(false);
    if (!result.ok) setError(result.error.message);
    else onChange();
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="flex h-24 items-center justify-center rounded-md bg-surface">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- image servie par l'API après contrôle d'accès
          <img
            src={url}
            alt={`${label} de ${signatory.fullName}`}
            className="max-h-20 max-w-full object-contain"
          />
        ) : (
          <span className="text-xs text-muted">Aucune image</span>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      <div className="flex gap-2 text-xs">
        <button
          type="button"
          className="text-primary hover:underline disabled:text-muted"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? 'Envoi…' : url ? 'Remplacer' : 'Déposer'}
        </button>
        {url && (
          <button
            type="button"
            className="text-danger hover:underline disabled:text-muted"
            disabled={busy}
            onClick={() => void remove()}
          >
            Retirer
          </button>
        )}
      </div>
    </div>
  );
}

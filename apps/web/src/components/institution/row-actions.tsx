'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/dialog';
import { apiFetch } from '@/lib/api-client';

/**
 * Actions d'une ligne archivable : modifier, archiver / restaurer, supprimer (avec confirmation).
 * Si la suppression est refusée (données liées), le message de l'API propose d'archiver.
 */
export function RowActions({
  basePath,
  id,
  label,
  archived,
  onEdit,
  onDone,
}: {
  basePath: string;
  id: string;
  label: string;
  archived: boolean;
  onEdit: () => void;
  onDone: () => void;
}) {
  const [action, setAction] = useState<'archive' | 'restore' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!action) return;
    setBusy(true);
    setError(null);
    const result =
      action === 'delete'
        ? await apiFetch(`${basePath}/${id}`, { method: 'DELETE' })
        : await apiFetch(`${basePath}/${id}/${action}`, { method: 'POST' });
    setBusy(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setAction(null);
    onDone();
  }

  const texts = {
    archive: {
      title: `Archiver « ${label} »`,
      message:
        'L’élément n’apparaîtra plus dans les listes ni dans les choix. Ses données sont conservées et il pourra être restauré.',
      confirm: 'Archiver',
    },
    restore: {
      title: `Restaurer « ${label} »`,
      message: 'L’élément redeviendra disponible.',
      confirm: 'Restaurer',
    },
    delete: {
      title: `Supprimer « ${label} »`,
      message:
        'La suppression n’est possible que si aucune donnée n’y est rattachée. Sinon, archivez-le.',
      confirm: 'Supprimer',
    },
  };
  const text = action ? texts[action] : null;

  return (
    <div className="flex justify-end gap-3 text-sm">
      {!archived && (
        <button type="button" className="text-primary hover:underline" onClick={onEdit}>
          Modifier
        </button>
      )}
      <button
        type="button"
        className="text-primary hover:underline"
        onClick={() => setAction(archived ? 'restore' : 'archive')}
      >
        {archived ? 'Restaurer' : 'Archiver'}
      </button>
      <button
        type="button"
        className="text-danger hover:underline"
        onClick={() => setAction('delete')}
      >
        Supprimer
      </button>
      <ConfirmDialog
        open={action !== null}
        title={text?.title ?? ''}
        message={text?.message}
        confirmLabel={text?.confirm ?? ''}
        danger={action === 'delete'}
        loading={busy}
        error={error && <Alert tone="error">{error}</Alert>}
        onConfirm={() => void run()}
        onClose={() => {
          setAction(null);
          setError(null);
        }}
      />
    </div>
  );
}

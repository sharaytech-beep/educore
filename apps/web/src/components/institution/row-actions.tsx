'use client';

import { Archive, ArchiveRestore, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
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
  canDelete = true,
}: {
  basePath: string;
  id: string;
  label: string;
  archived: boolean;
  onEdit: () => void;
  onDone: () => void;
  /** Faux pour les éléments qu'on archive sans jamais les supprimer. */
  canDelete?: boolean;
}) {
  const [action, setAction] = useState<'archive' | 'restore' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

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
    toast.success(
      action === 'delete'
        ? `« ${label} » supprimé.`
        : action === 'archive'
          ? `« ${label} » archivé.`
          : `« ${label} » restauré.`,
    );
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
    <div className="flex justify-end gap-1 opacity-70 transition-opacity group-hover:opacity-100">
      {!archived && (
        <IconAction label="Modifier" onClick={onEdit}>
          <Pencil className="size-4" />
        </IconAction>
      )}
      <IconAction
        label={archived ? 'Restaurer' : 'Archiver'}
        onClick={() => setAction(archived ? 'restore' : 'archive')}
      >
        {archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
      </IconAction>
      {canDelete && (
        <IconAction label="Supprimer" danger onClick={() => setAction('delete')}>
          <Trash2 className="size-4" />
        </IconAction>
      )}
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

export function IconAction({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`rounded-md p-1.5 transition-colors ${danger ? 'text-muted hover:bg-danger/10 hover:text-danger' : 'text-muted hover:bg-primary-light hover:text-primary'}`}
    >
      {children}
    </button>
  );
}

'use client';

import { Check, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useToast } from './toast';

/** Texte modifiable sur place : un clic ouvre la case, Entrée enregistre, Échap annule. */
export function InlineEdit({
  value,
  label,
  path,
  field,
  editable,
  onSaved,
  className,
}: {
  value: string;
  /** Ce qui est modifié (« Nom de la filière »), lu par les lecteurs d'écran. */
  label: string;
  path: string;
  field: string;
  editable: boolean;
  onSaved: () => void;
  className?: string;
}) {
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!editable) return <span className={className}>{value}</span>;
  if (draft === null) {
    return (
      <button
        type="button"
        onClick={() => setDraft(value)}
        title="Cliquer pour modifier"
        aria-label={`${label} : ${value}. Modifier`}
        className={cn(
          'group/edit inline-flex max-w-full items-center gap-1.5 rounded-md text-left hover:text-primary',
          className,
        )}
      >
        <span className="min-w-0 break-words">{value}</span>
        <Pencil
          className="size-3.5 shrink-0 text-muted opacity-60 group-hover/edit:text-primary group-hover/edit:opacity-100"
          aria-hidden
        />
      </button>
    );
  }

  async function save() {
    const next = (draft ?? '').trim();
    if (!next || next === value) return setDraft(null);
    setBusy(true);
    const res = await apiFetch(path, { method: 'PATCH', body: { [field]: next } });
    setBusy(false);
    if (!res.ok) return toast.error(res.error.message);
    toast.success('Modification enregistrée.');
    setDraft(null);
    onSaved();
  }

  return (
    <form
      className="flex w-full max-w-md items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <input
        autoFocus
        aria-label={label}
        value={draft}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setDraft(null)}
        className="h-9 min-w-0 flex-1 rounded-lg border border-primary bg-white px-2 text-sm text-navy outline-none focus:ring-2 focus:ring-primary/20"
      />
      <button
        type="submit"
        disabled={busy}
        aria-label="Enregistrer"
        className="rounded-md p-2 text-success hover:bg-success/10"
      >
        <Check className="size-4" />
      </button>
      <button
        type="button"
        disabled={busy}
        aria-label="Annuler"
        onClick={() => setDraft(null)}
        className="rounded-md p-2 text-muted hover:bg-surface"
      >
        <X className="size-4" />
      </button>
    </form>
  );
}

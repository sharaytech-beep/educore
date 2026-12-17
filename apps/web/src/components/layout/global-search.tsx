'use client';

import type { SearchGroup } from '@educore/validation';
import { ArrowRight, CornerDownLeft, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMe } from '@/components/providers/me-provider';
import { apiFetch } from '@/lib/api-client';
import { visibleNav } from '@/lib/nav';
import { cn } from '@/lib/utils';

interface Item {
  key: string;
  group: string;
  title: string;
  subtitle: string | null;
  href: string;
}

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Recherche globale (Ctrl+K) : les écrans accessibles, puis les données de l'établissement que l'API renvoie
 * selon les permissions (GET /search).
 */
export function GlobalSearch() {
  const me = useMe();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [searching, setSearching] = useState(false);
  const [cursor, setCursor] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || !me.activeInstitution) {
      setGroups([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      void apiFetch<SearchGroup[]>(`/search?q=${encodeURIComponent(term)}`).then((result) => {
        if (cancelled) return;
        setSearching(false);
        setGroups(result.ok ? result.data : []);
      });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, me.activeInstitution]);

  const items = useMemo<Item[]>(() => {
    const term = normalize(q.trim());
    const pages = visibleNav(me.permissions, me.disabledModules)
      .flatMap((g) => g.items)
      .filter((item) => !term || normalize(item.label).includes(term))
      .map((item) => ({
        key: `page:${item.href}`,
        group: 'Écrans',
        title: item.label,
        subtitle: null,
        href: item.href,
      }));
    const data = groups.flatMap((g) =>
      g.hits.map((h) => ({ key: `${g.label}:${h.id}`, group: g.label, ...h })),
    );
    return [...pages, ...data];
  }, [q, groups, me.permissions, me.disabledModules]);

  useEffect(() => setCursor(0), [items.length]);

  function close() {
    setOpen(false);
    setQ('');
    setGroups([]);
  }

  function go(item: Item | undefined) {
    if (!item) return;
    close();
    router.push(item.href);
  }

  let lastGroup = '';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 w-40 items-center gap-2 rounded-lg border border-line bg-surface/60 px-3 text-sm text-muted transition-colors hover:border-primary/40 hover:bg-white xl:flex 2xl:w-64"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Rechercher…</span>
        <kbd className="rounded border border-line bg-white px-1.5 text-[11px] font-medium">
          Ctrl K
        </kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg p-2 text-muted hover:bg-surface xl:hidden"
        aria-label="Rechercher"
      >
        <Search className="size-5" />
      </button>

      <dialog
        ref={dialog}
        onClose={close}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        aria-label="Recherche"
        className="mx-auto mt-[12vh] w-[calc(100%-1.5rem)] max-w-xl rounded-2xl border border-line bg-white p-0 shadow-pop backdrop:bg-navy/40 backdrop:backdrop-blur-[2px]"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-5 text-muted" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(c + 1, items.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(c - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                go(items[cursor]);
              }
            }}
            placeholder="Écran, campus, salle…"
            aria-label="Rechercher"
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-navy outline-none placeholder:text-muted"
          />
          {searching && <span className="text-xs text-muted">Recherche…</span>}
        </div>
        <div className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted">
              {q.trim().length < 2 ? 'Saisissez au moins 2 caractères.' : 'Aucun résultat.'}
            </p>
          ) : (
            <ul role="listbox" aria-label="Résultats">
              {items.map((item, index) => {
                const header = item.group !== lastGroup ? item.group : null;
                lastGroup = item.group;
                return (
                  <li key={item.key}>
                    {header && (
                      <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                        {header}
                      </p>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === cursor}
                      onMouseEnter={() => setCursor(index)}
                      onClick={() => go(item)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left',
                        index === cursor ? 'bg-primary-light' : 'hover:bg-surface',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-navy">
                          {item.title}
                        </span>
                        {item.subtitle && (
                          <span className="block truncate text-xs text-muted">{item.subtitle}</span>
                        )}
                      </span>
                      {index === cursor ? (
                        <CornerDownLeft className="size-4 text-primary" aria-hidden />
                      ) : (
                        <ArrowRight className="size-4 text-line" aria-hidden />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <p className="border-t border-line px-4 py-2 text-xs text-muted">
          ↑ ↓ pour naviguer · Entrée pour ouvrir · Échap pour fermer
        </p>
      </dialog>
    </>
  );
}

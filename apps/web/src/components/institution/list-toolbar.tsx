'use client';

import { Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { CheckboxField } from '@/components/ui/select';

/** Paramètres de liste côté serveur : ?page=&pageSize=&q=&includeArchived= (+ filtres propres à l'écran). */
export function useListQuery(extra: Record<string, string | undefined> = {}, pageSize = 20) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  // Recherche lancée 300 ms après la dernière frappe.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (q) params.set('q', q);
  if (includeArchived) params.set('includeArchived', 'true');
  for (const [key, value] of Object.entries(extra)) if (value) params.set(key, value);

  return {
    query: params.toString(),
    page,
    setPage,
    search,
    setSearch,
    includeArchived,
    setIncludeArchived: (v: boolean) => {
      setIncludeArchived(v);
      setPage(1);
    },
  };
}

export function ListToolbar({
  search,
  onSearch,
  placeholder,
  includeArchived,
  onIncludeArchived,
  children,
  actions,
}: {
  search: string;
  onSearch: (v: string) => void;
  placeholder: string;
  includeArchived?: boolean;
  onIncludeArchived?: (v: boolean) => void;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="filter-row flex flex-wrap items-end gap-3">
      <div className="relative min-w-56 flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={placeholder}
          aria-label="Rechercher"
          className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </div>
      {children}
      {onIncludeArchived && (
        <div className="pb-2">
          <CheckboxField
            label="Afficher les archivés"
            checked={includeArchived ?? false}
            onChange={onIncludeArchived}
          />
        </div>
      )}
      {actions && <div className="ml-auto">{actions}</div>}
    </div>
  );
}

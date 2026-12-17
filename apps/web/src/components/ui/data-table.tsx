'use client';

import type { PaginatedResult } from '@educore/validation';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileSpreadsheet,
  FileText,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { downloadFile } from '@/lib/download';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Pagination } from './pagination';
import { FilterSelect } from './filter-select';
import { EmptyState, LoadError, Loading } from './states';
import { Table, Td, Th, THead, Tr } from './table';
import { useToast } from './toast';

export interface DataColumn<T> {
  key: string;
  header: string;
  /** Champ de tri côté serveur (absent : colonne non triable). */
  sortKey?: string;
  align?: 'right';
  className?: string;
  render: (row: T) => ReactNode;
}

/**
 * Tableau de données branché sur une liste de l'API (CLAUDE.md §6) : pagination, tri, recherche et filtres
 * côté serveur (?page=&pageSize=&sort=&q=…), sélection de lignes, export Excel et PDF de la liste filtrée.
 */
export function DataTable<T extends { id: string }>({
  endpoint,
  columns,
  params = {},
  filters,
  exportPath,
  pdfExportPath,
  actions,
  searchPlaceholder = 'Rechercher…',
  unit,
  defaultSort,
  selectable = false,
  bulkActions,
  empty,
  onRowClick,
  reloadKey = 0,
  pageSize = 20,
}: {
  endpoint: string;
  columns: DataColumn<T>[];
  /** Filtres propres à l'écran, ajoutés à la requête. */
  params?: Record<string, string | undefined>;
  filters?: ReactNode;
  exportPath?: string;
  /** Export PDF sur papier à en-tête (mêmes filtres que la liste). */
  pdfExportPath?: string;
  /** Boutons propres à l'écran, à droite de la barre d'outils. */
  actions?: ReactNode;
  searchPlaceholder?: string;
  /** Ex. « utilisateur(s) », pour le pied de pagination. */
  unit: string;
  defaultSort?: string;
  selectable?: boolean;
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  empty: { icon?: ReactNode; title: string; description?: string; action?: ReactNode };
  onRowClick?: (row: T) => void;
  /** Change pour recharger la liste (après une action). */
  reloadKey?: number;
  pageSize?: number;
}) {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<string | undefined>(defaultSort);
  const [selected, setSelected] = useState<Map<string, T>>(new Map());
  /** Téléphone : filtres, tri et exports repliés, pour que la liste arrive tout de suite. */
  const [toolsOpen, setToolsOpen] = useState(false);
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filterKey = JSON.stringify(params);
  useEffect(() => setPage(1), [filterKey]);

  const filterQuery = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (sort) p.set('sort', sort);
    for (const [key, value] of Object.entries(params)) if (value) p.set(key, value);
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filterKey résume params
  }, [q, sort, filterKey]);

  const listQuery = new URLSearchParams(filterQuery);
  listQuery.set('page', String(page));
  listQuery.set('pageSize', String(pageSize));
  const { data, error, loading, reload } = useApi<PaginatedResult<T>>(
    `${endpoint}?${listQuery.toString()}`,
  );

  useEffect(() => {
    if (reloadKey > 0) reload();
  }, [reloadKey, reload]);

  function toggleSort(key: string) {
    setSort((current) => (current === key ? `-${key}` : current === `-${key}` ? undefined : key));
    setPage(1);
  }

  async function exportList(kind: 'xlsx' | 'pdf') {
    const path = kind === 'xlsx' ? exportPath : pdfExportPath;
    if (!path) return;
    setExporting(kind);
    const query = filterQuery.toString();
    const result = await downloadFile(query ? `${path}?${query}` : path);
    setExporting(null);
    if (!result.ok) toast.error(result.error.message);
  }

  const rows = data?.data ?? [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const sortable = columns.filter((c) => c.sortKey);
  const hasTools = !!filters || sortable.length > 0 || !!exportPath || !!pdfExportPath;
  const clear = () => setSelected(new Map());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 sm:gap-3">
        <label className="relative min-w-0 flex-1 sm:min-w-56 sm:max-w-sm">
          <span className="sr-only">{searchPlaceholder}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm text-navy shadow-sm outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>
        {hasTools && (
          <Button
            type="button"
            variant="secondary"
            className={cn('px-3 sm:hidden', toolsOpen && 'text-primary ring-primary')}
            aria-expanded={toolsOpen}
            icon={<SlidersHorizontal className="size-4" />}
            onClick={() => setToolsOpen((o) => !o)}
          >
            Filtres
          </Button>
        )}
        {(filters || sortable.length > 0) && (
          <div
            className={cn(
              'w-full grid-cols-2 items-end gap-3 rounded-xl border border-line bg-white p-3 shadow-card sm:contents max-sm:[&_select]:w-full max-sm:[&>*]:w-full max-sm:[&>*]:min-w-0',
              toolsOpen ? 'grid' : 'hidden',
            )}
          >
            {filters}
            {sortable.length > 0 && (
              <div className="sm:hidden">
                <FilterSelect
                  label="Trier par"
                  value={sort ?? ''}
                  onChange={(v) => {
                    setSort(v || undefined);
                    setPage(1);
                  }}
                >
                  <option value="">Tri par défaut</option>
                  {sortable.flatMap((c) => [
                    <option key={c.key} value={c.sortKey}>
                      {c.header} ↑
                    </option>,
                    <option key={`-${c.key}`} value={`-${c.sortKey}`}>
                      {c.header} ↓
                    </option>,
                  ])}
                </FilterSelect>
              </div>
            )}
          </div>
        )}
        {(exportPath || pdfExportPath || actions) && (
          <div
            className={cn(
              'ml-auto flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:flex-auto max-sm:[&>button]:whitespace-nowrap',
              !actions && !toolsOpen && 'max-sm:hidden',
            )}
          >
            {exportPath && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={cn(!toolsOpen && 'max-sm:hidden')}
                loading={exporting === 'xlsx'}
                icon={<FileSpreadsheet className="size-4" />}
                onClick={() => void exportList('xlsx')}
              >
                Exporter (Excel)
              </Button>
            )}
            {pdfExportPath && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={cn(!toolsOpen && 'max-sm:hidden')}
                loading={exporting === 'pdf'}
                icon={<FileText className="size-4" />}
                onClick={() => void exportList('pdf')}
              >
                Exporter (PDF)
              </Button>
            )}
            {actions}
          </div>
        )}
      </div>

      {selectable && selected.size > 0 && bulkActions && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-primary-light px-4 py-2 text-sm">
          <span className="font-medium text-navy">{selected.size} sélectionné(s)</span>
          {bulkActions([...selected.values()], clear)}
          <button type="button" className="ml-auto text-primary hover:underline" onClick={clear}>
            Annuler la sélection
          </button>
        </div>
      )}

      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={empty.icon}
          title={q || filterKey !== '{}' ? 'Aucun résultat' : empty.title}
          action={q || filterKey !== '{}' ? undefined : empty.action}
        >
          {q || filterKey !== '{}'
            ? 'Aucun élément ne correspond à la recherche ou aux filtres.'
            : empty.description}
        </EmptyState>
      ) : (
        <>
          <Table className={cn(loading && 'opacity-60 transition-opacity')}>
            <THead>
              <tr>
                {selectable && (
                  <Th className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Tout sélectionner sur la page"
                      checked={allSelected}
                      onChange={() => {
                        const next = new Map(selected);
                        for (const r of rows) {
                          if (allSelected) next.delete(r.id);
                          else next.set(r.id, r);
                        }
                        setSelected(next);
                      }}
                      className="size-4 accent-[var(--color-primary)]"
                    />
                  </Th>
                )}
                {columns.map((c) => (
                  <Th
                    key={c.key}
                    align={c.align}
                    aria-sort={
                      c.sortKey && sort === c.sortKey
                        ? 'ascending'
                        : c.sortKey && sort === `-${c.sortKey}`
                          ? 'descending'
                          : undefined
                    }
                  >
                    {c.sortKey ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 uppercase hover:text-navy"
                        onClick={() => toggleSort(c.sortKey!)}
                      >
                        {c.header}
                        {sort === c.sortKey ? (
                          <ArrowUp className="size-3.5" />
                        ) : sort === `-${c.sortKey}` ? (
                          <ArrowDown className="size-3.5" />
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-40" />
                        )}
                      </button>
                    ) : (
                      c.header
                    )}
                  </Th>
                ))}
              </tr>
            </THead>
            <tbody>
              {rows.map((row) => (
                <Tr
                  key={row.id}
                  className={cn(onRowClick && 'cursor-pointer')}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {selectable && (
                    <Td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label="Sélectionner la ligne"
                        checked={selected.has(row.id)}
                        onChange={() => {
                          const next = new Map(selected);
                          if (next.has(row.id)) next.delete(row.id);
                          else next.set(row.id, row);
                          setSelected(next);
                        }}
                        className="size-4 accent-[var(--color-primary)]"
                      />
                    </Td>
                  )}
                  {columns.map((c) => (
                    <Td key={c.key} align={c.align} className={c.className}>
                      {c.render(row)}
                    </Td>
                  ))}
                </Tr>
              ))}
            </tbody>
          </Table>
          {data && <Pagination meta={data.meta} onPage={setPage} unit={unit} />}
        </>
      )}
    </div>
  );
}

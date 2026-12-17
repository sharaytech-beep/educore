'use client';

import { useEffect, useRef } from 'react';
import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/**
 * Tableau de données : en-têtes discrets, lignes aérées, survol. Sur téléphone, chaque ligne devient une carte
 * (`.table-cards`) : le nom (ou la première cellule) sert de titre, les autres reprennent l'en-tête de leur colonne.
 */
/** Colonnes d'identifiant (ou case à cocher) : le titre de la carte est alors la colonne suivante, le nom. */
const CODE_HEADERS = new Set(['', 'Matricule', 'Dossier']);

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const table = ref.current;
    if (!table) return;
    const label = () => {
      const heads = [...table.querySelectorAll('thead tr:last-child > th')].map(
        (th) => th.textContent?.trim() ?? '',
      );
      const title = heads.length > 1 && CODE_HEADERS.has(heads[0] ?? '') ? 1 : 0;
      for (const row of table.querySelectorAll('tbody > tr, tfoot > tr')) {
        let column = 0;
        for (const cell of row.children) {
          if (!(cell instanceof HTMLTableCellElement)) continue;
          const text = cell.colSpan > 1 ? '' : (heads[column] ?? '');
          if (cell.dataset.label !== text) cell.dataset.label = text;
          const isTitle = column === title && cell.colSpan === 1;
          if ('title' in cell.dataset !== isTitle) {
            if (isTitle) cell.dataset.title = '';
            else delete cell.dataset.title;
          }
          column += cell.colSpan;
        }
      }
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(table, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return (
    <div className={cn('relative -mx-px overflow-x-auto', className)}>
      <table
        ref={ref}
        className="table-cards w-full border-separate border-spacing-0 text-left text-sm"
      >
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead>{children}</thead>;
}

export function Th({
  className,
  align,
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: 'right' }) {
  return (
    <th
      className={cn(
        'whitespace-nowrap border-y border-line bg-slate-50/80 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted first:rounded-l-lg first:border-l last:rounded-r-lg last:border-r',
        align === 'right' && 'text-right',
        className,
      )}
      {...props}
    />
  );
}

export function Tr({
  className,
  muted,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & { muted?: boolean }) {
  return (
    <tr
      className={cn(
        'group transition-colors hover:bg-slate-50/70',
        muted && 'text-muted',
        className,
      )}
      {...props}
    />
  );
}

export function Td({
  className,
  align,
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: 'right' }) {
  return (
    <td
      className={cn(
        'border-b border-line/70 px-4 py-3 align-middle',
        align === 'right' && 'text-right',
        className,
      )}
      {...props}
    />
  );
}

import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** Tableau de données : en-têtes discrets, lignes aérées, survol, défilement horizontal sur petit écran. */
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative -mx-px overflow-x-auto', className)}>
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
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

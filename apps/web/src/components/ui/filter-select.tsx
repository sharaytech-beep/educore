import type { ReactNode } from 'react';

/** Filtre compact d'une liste (au-dessus d'un DataTable). */
export function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 max-w-full rounded-lg border border-line bg-white px-3 text-sm text-navy shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
    >
      {children}
    </select>
  );
}

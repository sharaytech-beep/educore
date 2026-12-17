import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  primary: 'bg-primary-light text-primary',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/15 text-warning',
  navy: 'bg-navy/5 text-navy',
} as const;

/** Indicateur clé : valeur lue en base, jamais codée en dur. */
export function KpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'primary',
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: ReactNode;
  tone?: keyof typeof TONES;
  href?: string;
}) {
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-1.5 text-2xl font-semibold tracking-tight text-navy">{value}</p>
        {hint && <p className="mt-1 truncate text-xs text-muted">{hint}</p>}
      </div>
      <div
        className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', TONES[tone])}
      >
        {icon}
      </div>
    </div>
  );
  const classes = 'block rounded-xl border border-line bg-white p-4 shadow-card sm:p-5';
  return href ? (
    <Link
      href={href}
      className={cn(classes, 'transition hover:border-primary/40 hover:shadow-pop')}
    >
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

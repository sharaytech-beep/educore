import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const TONES = {
  error: 'bg-danger/10 text-danger ring-danger/20',
  success: 'bg-success/10 text-success ring-success/20',
  info: 'bg-primary-light text-navy ring-primary/20',
  warning: 'bg-warning/10 text-navy ring-warning/30',
} as const;

export function Alert({
  tone = 'info',
  children,
  className,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-lg px-3.5 py-2.5 text-sm ring-1', TONES[tone], className)}
    >
      {children}
    </div>
  );
}

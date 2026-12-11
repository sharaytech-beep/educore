import { formatFcfa } from '@educore/shared';
import type { ReactNode } from 'react';
import { Badge } from './badge';

/** Montant en FCFA, sans décimales : « 500 000 FCFA ». */
export function MoneyDisplay({ amount }: { amount: number | bigint }) {
  return <span className="tabular-nums">{formatFcfa(amount)}</span>;
}

/** Date au format sénégalais (fr-SN), avec l'heure si demandé. */
export function DateDisplay({
  value,
  withTime = false,
}: {
  value: string | Date | null;
  withTime?: boolean;
}) {
  if (!value) return <span className="text-muted">—</span>;
  const date = typeof value === 'string' ? new Date(value) : value;
  return (
    <time dateTime={date.toISOString()} className="tabular-nums">
      {date.toLocaleDateString('fr-SN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
        timeZone: 'Africa/Dakar',
      })}
    </time>
  );
}

const STATUS_TONES = {
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
  neutral: 'neutral',
} as const;

/** Statut métier avec sa couleur (vert : actif / validé, orange : en attente, rouge : bloqué). */
export function StatusBadge({
  tone,
  children,
}: {
  tone: keyof typeof STATUS_TONES;
  children: ReactNode;
}) {
  return <Badge tone={STATUS_TONES[tone]}>{children}</Badge>;
}

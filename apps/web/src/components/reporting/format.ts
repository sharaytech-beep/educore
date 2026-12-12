import { formatFcfa } from '@educore/shared';
import type { IndicatorUnit } from '@educore/validation';

/** Valeur d'un indicateur selon son unité (FCFA sans décimale, % à une décimale, moyenne à deux). */
export function formatValue(
  value: number | null | undefined,
  unit: IndicatorUnit | 'text' | undefined,
): string {
  if (value === null || value === undefined) return '—';
  switch (unit) {
    case 'fcfa':
      return formatFcfa(value);
    case 'percent':
      return `${value.toLocaleString('fr-SN', { maximumFractionDigits: 1 })} %`;
    case 'average':
      return value.toLocaleString('fr-SN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    default:
      return value.toLocaleString('fr-SN');
  }
}

/** Graduation compacte d'un axe (1,2 M, 350 k). */
export function compactValue(value: number, unit: IndicatorUnit): string {
  if (unit === 'percent') return `${value} %`;
  if (Math.abs(value) >= 1_000_000)
    return `${(value / 1_000_000).toLocaleString('fr-SN', { maximumFractionDigits: 1 })} M`;
  if (Math.abs(value) >= 10_000)
    return `${(value / 1_000).toLocaleString('fr-SN', { maximumFractionDigits: 0 })} k`;
  return value.toLocaleString('fr-SN');
}

/** Écart avec l'année précédente : en points pour un taux, en % sinon. */
export function delta(
  current: number | null,
  previous: number | null,
  unit: IndicatorUnit,
): { label: string; direction: 'up' | 'down' | 'flat' } | null {
  if (current === null || previous === null) return null;
  const diff = current - previous;
  const direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  if (unit === 'percent') {
    const pts = Math.round(diff * 10) / 10;
    return {
      label: `${pts > 0 ? '+' : ''}${pts.toLocaleString('fr-SN')} pt`,
      direction,
    };
  }
  if (previous === 0) return diff === 0 ? { label: '=', direction } : null;
  const pct = Math.round((diff / Math.abs(previous)) * 1000) / 10;
  return { label: `${pct > 0 ? '+' : ''}${pct.toLocaleString('fr-SN')} %`, direction };
}

export const frDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

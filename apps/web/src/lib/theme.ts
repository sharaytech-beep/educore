import type { CSSProperties } from 'react';

/** Couleurs EDUCORE (PRD §9.1), utilisées quand l'établissement n'a pas de charte. */
export const DEFAULT_BRAND = { primary: '#670CD7', accent: '#670CD7', navy: '#1E0B3D' } as const;

const HEX = /^#[0-9a-f]{6}$/i;

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mélange `hex` avec `target` (0 : hex inchangé, 1 : target). */
export function mix(hex: string, target: string, ratio: number): string {
  const a = rgb(hex);
  const b = rgb(target);
  return `#${a
    .map((v, i) =>
      Math.round(v + ((b[i] ?? 0) - v) * ratio)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/**
 * Variables CSS de la charte de l'établissement : boutons, liens, onglets (primary), fond de la sidebar et titres
 * (navy : la couleur principale très foncée), touches d'accent. Sans charte : aucune variable, couleurs EDUCORE.
 */
export function brandStyle(
  brand: { primary: string | null; accent: string | null } | undefined,
): CSSProperties {
  const primary = brand?.primary && HEX.test(brand.primary) ? brand.primary : null;
  if (!primary) return {};
  const accent = brand?.accent && HEX.test(brand.accent) ? brand.accent : primary;
  return {
    '--color-primary': primary,
    '--color-primary-light': mix(primary, '#ffffff', 0.92),
    '--color-navy': mix(primary, '#000000', 0.68),
    '--color-accent': accent,
    '--color-accent-light': mix(accent, '#ffffff', 0.9),
    '--ring': primary,
  } as CSSProperties;
}

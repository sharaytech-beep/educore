/**
 * Lecture de la matrice de PERMISSIONS.md (§3).
 * Sert au test qui garantit que le catalogue du code et le document lisible restent identiques.
 */

export type Grant = 'full' | 'policy';

export interface MatrixRow {
  code: string;
  label: string | null;
  grants: Record<string, Grant>;
}

const CELL_GRANT = (cell: string): Grant | null => {
  if (cell.startsWith('✅')) return 'full';
  if (cell.startsWith('🎯')) return 'policy';
  return null;
};

/** Développe `a.b.c` / `.d` / `.e.f` en codes complets (le suffixe remplace les derniers segments). */
export function expandCodes(cell: string): string[] {
  const parts = [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '');
  const first = parts[0];
  if (!first) return [];
  const base = first.split('.');
  return parts.map((part) => {
    if (!part.startsWith('.')) return part;
    const suffix = part.slice(1).split('.');
    return [...base.slice(0, base.length - suffix.length), ...suffix].join('.');
  });
}

/** Extrait toutes les lignes de permissions des tableaux de la section 3 de PERMISSIONS.md. */
export function parsePermissionMatrix(markdown: string): MatrixRow[] {
  const rows: MatrixRow[] = [];
  let header: string[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.startsWith('|')) {
      header = [];
      continue;
    }
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells[0] === 'Permission') {
      header = cells;
      continue;
    }
    if (header.length === 0 || !cells[0]?.startsWith('`')) continue;
    const label = /\(([^)]+)\)\s*$/.exec(cells[0])?.[1] ?? null;
    const grants: Record<string, Grant> = {};
    header.slice(1).forEach((role, i) => {
      const grant = CELL_GRANT(cells[i + 1] ?? '');
      if (grant) grants[role] = grant;
    });
    for (const code of expandCodes(cells[0])) rows.push({ code, label, grants });
  }
  return rows;
}

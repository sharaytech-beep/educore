import { HttpStatus } from '@nestjs/common';
import type { ListQuery, PaginatedResult } from '@educore/validation';
import { requireContext } from './context/request-context';
import { ApiException } from './errors/api-exception';

/** Établissement courant (garanti par @RequirePermission pour une permission d'établissement). */
export function currentInstitutionId(): string {
  const id = requireContext().institutionId;
  if (!id) {
    throw new ApiException(
      HttpStatus.FORBIDDEN,
      'NO_ACTIVE_INSTITUTION',
      'Choisissez un établissement pour effectuer cette action.',
    );
  }
  return id;
}

export function currentUserId(): string | null {
  return requireContext().userId ?? null;
}

/** Date calendaire (colonne date) ↔ AAAA-MM-JJ, toujours en UTC pour ne jamais décaler d'un jour. */
export function fromIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function notFound(message: string): ApiException {
  return new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', message);
}

export function conflict(code: string, message: string, details?: unknown): ApiException {
  return new ApiException(HttpStatus.CONFLICT, code, message, details);
}

/**
 * Nom de la contrainte PostgreSQL violée, si l'erreur en cite une parmi `names`.
 * Les messages de PostgreSQL peuvent être traduits : on cherche le nom de la contrainte, jamais le texte.
 */
export function violatedConstraint(error: unknown, names: readonly string[]): string | null {
  if (!(error instanceof Error)) return null;
  const meta = (error as { meta?: unknown }).meta;
  const text = `${error.message} ${meta ? JSON.stringify(meta) : ''}`;
  return names.find((name) => text.includes(name)) ?? null;
}

export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

/**
 * Tri côté serveur : `sort` = « champ » ou « -champ », plusieurs séparés par des virgules,
 * limité aux champs autorisés (les autres sont ignorés).
 */
export function orderByFrom(
  sort: string | undefined,
  allowed: readonly string[],
  fallback: Record<string, 'asc' | 'desc'>[],
): Record<string, 'asc' | 'desc'>[] {
  if (!sort) return fallback;
  const order = sort
    .split(',')
    .map((part) => {
      const desc = part.startsWith('-');
      const field = desc ? part.slice(1) : part;
      return allowed.includes(field)
        ? { [field]: desc ? ('desc' as const) : ('asc' as const) }
        : null;
    })
    .filter((entry): entry is Record<string, 'asc' | 'desc'> => entry !== null);
  return order.length > 0 ? order : fallback;
}

export function paginated<T>(rows: T[], total: number, query: ListQuery): PaginatedResult<T> {
  return {
    data: rows,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}

export function skipTake(query: ListQuery): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

/** Date du jour AAAA-MM-JJ dans un fuseau (par défaut celui de l'établissement, Africa/Dakar). */
export function todayIso(timeZone = 'Africa/Dakar'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

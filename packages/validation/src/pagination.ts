import { z } from 'zod';

/**
 * Paramètres de liste communs à toutes les routes : ?page=&pageSize=&sort=&q=
 * (CLAUDE.md §6). `sort` : `champ` ou `-champ` (décroissant), plusieurs séparés par des virgules.
 */
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z
    .string()
    .regex(/^-?[a-zA-Z][a-zA-Z0-9_.]*(,-?[a-zA-Z][a-zA-Z0-9_.]*)*$/, 'Tri invalide')
    .optional(),
  q: z.string().trim().max(200).optional(),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export interface PaginatedResult<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

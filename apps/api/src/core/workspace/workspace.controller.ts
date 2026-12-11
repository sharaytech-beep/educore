import { Controller, Get, Query } from '@nestjs/common';
import { searchQuerySchema, type SearchGroup } from '@educore/validation';
import type { z } from 'zod';
import { Authenticated } from '../auth/decorators';
import { requireContext } from '../context/request-context';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import { WorkspaceRegistry } from './workspace.registry';

const HITS_PER_GROUP = 5;

@Controller()
export class WorkspaceController {
  constructor(private readonly registry: WorkspaceRegistry) {}

  /**
   * Recherche globale (Ctrl+K) : interroge les fournisseurs dont l'utilisateur a la permission (ce qui exclut
   * aussi les modules désactivés), dans l'établissement courant uniquement.
   */
  @Authenticated()
  @Get('search')
  async search(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: z.infer<typeof searchQuerySchema>,
  ): Promise<SearchGroup[]> {
    const ctx = requireContext();
    if (!ctx.institutionId) return [];
    const providers = this.registry.search.filter((p) => ctx.permissions?.has(p.permission));
    const groups = await Promise.all(
      providers.map(async (p) => ({
        label: p.label,
        hits: await p.search(query.q, HITS_PER_GROUP),
      })),
    );
    return groups.filter((g) => g.hits.length > 0);
  }
}

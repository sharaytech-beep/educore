import { Injectable } from '@nestjs/common';
import type { PermissionCode } from '@educore/permissions';
import type { SearchHit } from '@educore/validation';
import type { IndicatorDefinition } from './indicators';

/** Fournisseur de résultats pour la recherche globale (Ctrl+K), déclaré par un module. */
export interface SearchProvider {
  label: string;
  /** Permission nécessaire pour voir ces résultats (et donc module activé). */
  permission: PermissionCode;
  search(q: string, limit: number): Promise<SearchHit[]>;
}

/**
 * Registres communs de l'espace de travail : chaque module y inscrit ses fournisseurs au démarrage
 * (onModuleInit). Le socle n'importe ainsi aucun module métier (CLAUDE.md §4, règles de dépendance).
 */
@Injectable()
export class WorkspaceRegistry {
  readonly search: SearchProvider[] = [];
  /** Indicateurs des rapports et du tableau de bord (module 18), par code. */
  readonly indicators = new Map<string, IndicatorDefinition>();

  addSearch(provider: SearchProvider): void {
    this.search.push(provider);
  }

  addIndicator(indicator: IndicatorDefinition): void {
    if (this.indicators.has(indicator.code)) {
      throw new Error(`Indicateur déclaré deux fois : ${indicator.code}`);
    }
    this.indicators.set(indicator.code, indicator);
  }
}

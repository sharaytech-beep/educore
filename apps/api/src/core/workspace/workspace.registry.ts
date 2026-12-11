import { Injectable } from '@nestjs/common';
import type { PermissionCode } from '@educore/permissions';
import type { DashboardBreakdown, DashboardKpi, SearchHit } from '@educore/validation';

/** Fournisseur de résultats pour la recherche globale (Ctrl+K), déclaré par un module. */
export interface SearchProvider {
  label: string;
  /** Permission nécessaire pour voir ces résultats (et donc module activé). */
  permission: PermissionCode;
  search(q: string, limit: number): Promise<SearchHit[]>;
}

/** Fournisseur d'indicateurs du tableau de bord, déclaré par un module : seulement des données réelles. */
export interface DashboardProvider {
  permission: PermissionCode;
  kpis?(): Promise<DashboardKpi[]>;
  breakdowns?(): Promise<DashboardBreakdown[]>;
}

/**
 * Registres communs de l'espace de travail : chaque module y inscrit ses fournisseurs au démarrage
 * (onModuleInit). Le socle n'importe ainsi aucun module métier (CLAUDE.md §4, règles de dépendance).
 */
@Injectable()
export class WorkspaceRegistry {
  readonly search: SearchProvider[] = [];
  readonly dashboard: DashboardProvider[] = [];

  addSearch(provider: SearchProvider): void {
    this.search.push(provider);
  }

  addDashboard(provider: DashboardProvider): void {
    this.dashboard.push(provider);
  }
}

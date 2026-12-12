import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type {
  CompareDto,
  CompareQuery,
  IndicatorDefinitionDto,
  IndicatorResult,
  IndicatorValueDto,
  ReportCategory,
  ReportDto,
  ReportFilters,
  ReportScopeDto,
} from '@educore/validation';
import { currentInstitutionId, notFound, todayIso } from '../../core/common';
import { requireContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import type { IndicatorDefinition, IndicatorScope } from '../../core/workspace/indicators';
import { WorkspaceRegistry } from '../../core/workspace/workspace.registry';
import { StructureService } from '../academics/structure.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { SitesService } from '../institution/sites.service';
import { ReportingRepository } from './reporting.repository';
import {
  cacheKey,
  ignoredFilters,
  previousYear,
  scopeForYear,
  type YearRow,
} from './reporting.rules';

/** Un calcul plus long que ce seuil est gardé en cache (D-80). */
const CACHE_MIN_MS = 300;
const CACHE_TTL_MS = 10 * 60_000;

export interface ResolvedScope {
  scope: IndicatorScope;
  dto: ReportScopeDto;
  years: YearRow[];
}

function emptyResult(kind: IndicatorDefinition['kind']): IndicatorResult {
  switch (kind) {
    case 'metric':
      return { kind, value: null, hint: 'Calcul impossible pour le moment' };
    case 'breakdown':
      return { kind, rows: [] };
    case 'series':
      return { kind, points: [] };
    case 'table':
      return { kind, columns: [], rows: [] };
    case 'list':
      return { kind, items: [] };
  }
}

/**
 * Module 18 : calcul des indicateurs déclarés par les modules (PRD module 19, §5). Vérifie les filtres dans
 * l'établissement courant, ne sert que les indicateurs autorisés (permission et module source activé), met en
 * cache les calculs longs et ajoute la valeur de l'année précédente aux indicateurs chiffrés.
 */
@Injectable()
export class ReportingService {
  private readonly logger = new Logger('Reporting');

  constructor(
    private readonly registry: WorkspaceRegistry,
    private readonly years: AcademicYearsService,
    private readonly structure: StructureService,
    private readonly sites: SitesService,
    private readonly repository: ReportingRepository,
  ) {}

  /** Indicateurs que l'utilisateur courant peut voir. */
  visible(): IndicatorDefinition[] {
    const ctx = requireContext();
    return [...this.registry.indicators.values()].filter(
      (i) =>
        ctx.permissions?.has(i.permission) &&
        (i.module === 'core' || !ctx.disabledModules?.has(i.module)),
    );
  }

  catalogue(): IndicatorDefinitionDto[] {
    return this.visible().map((i) => ({
      code: i.code,
      label: i.label,
      description: i.description,
      category: i.category,
      module: i.module,
      unit: i.unit,
      kind: i.kind,
      chart: i.chart ?? null,
      filters: [...i.filters],
      inReports: i.inReports !== false,
      comparable: i.kind === 'metric' && i.filters.includes('academicYearId'),
      dashboard: i.dashboard?.size ?? null,
      href: i.href ?? null,
    }));
  }

  private async yearRows(): Promise<YearRow[]> {
    const page = await this.years.list({ page: 1, pageSize: 100 });
    return page.data.map((y) => ({
      id: y.id,
      name: y.name,
      startDate: y.startDate,
      endDate: y.endDate,
    }));
  }

  /** Vérifie les filtres dans l'établissement courant et calcule la portée (année, période, structure). */
  async resolve(filters: ReportFilters): Promise<ResolvedScope> {
    const [years, active] = await Promise.all([this.yearRows(), this.years.resolveActive()]);
    let year: YearRow | null = null;
    if (filters.academicYearId) {
      year = years.find((y) => y.id === filters.academicYearId) ?? null;
      if (!year) await this.years.get(filters.academicYearId); // 404 hors de l'établissement
    } else if (active) {
      year = years.find((y) => y.id === active.id) ?? null;
    }
    const [campus, program, level] = await Promise.all([
      filters.campusId ? this.sites.getCampus(filters.campusId) : null,
      filters.programId ? this.structure.program(filters.programId) : null,
      filters.levelId ? this.structure.level(filters.levelId) : null,
    ]);
    if (program && level && level.programId !== program.id) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'Ce niveau n’appartient pas à la formation choisie.',
        [{ path: 'levelId', message: 'Niveau d’une autre formation.' }],
      );
    }
    const today = todayIso();
    const period =
      filters.from || filters.to
        ? {
            from: filters.from ?? year?.startDate ?? `${(filters.to ?? today).slice(0, 4)}-01-01`,
            to: filters.to ?? year?.endDate ?? today,
          }
        : null;
    if (period && period.from > period.to) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        'La date de fin doit suivre la date de début.',
        [{ path: 'to', message: 'Période invalide.' }],
      );
    }
    const from = period?.from ?? year?.startDate ?? `${today.slice(0, 4)}-01-01`;
    const to = period?.to ?? year?.endDate ?? `${today.slice(0, 4)}-12-31`;
    const scope: IndicatorScope = {
      institutionId: currentInstitutionId(),
      year,
      from,
      to,
      period,
      today,
      campusId: campus?.id ?? null,
      programId: program?.id ?? null,
      levelId: level?.id ?? null,
    };
    return {
      scope,
      years,
      dto: {
        academicYear: year ? { id: year.id, name: year.name } : null,
        from,
        to,
        campus: campus?.name ?? null,
        program: program?.name ?? null,
        level: level?.name ?? null,
      },
    };
  }

  /** Calcule un indicateur, en passant par le cache pour les calculs longs. */
  private async compute(
    indicator: IndicatorDefinition,
    scope: IndicatorScope,
    refresh: boolean,
  ): Promise<{ result: IndicatorResult; computedAt: Date }> {
    const key = cacheKey(indicator.code, scope);
    if (!refresh) {
      const hit = await this.repository.cached(key);
      if (hit)
        return { result: hit.payload as unknown as IndicatorResult, computedAt: hit.computedAt };
    }
    const started = Date.now();
    try {
      const result = await indicator.compute(scope);
      const duration = Date.now() - started;
      if (duration >= CACHE_MIN_MS) {
        await this.repository.store(key, result as never, duration, CACHE_TTL_MS);
        if (Math.random() < 0.05) await this.repository.purge();
      }
      return { result, computedAt: new Date() };
    } catch (error) {
      this.logger.error(
        `Indicateur ${indicator.code} : ${(error as Error).message}`,
        (error as Error).stack,
      );
      return { result: emptyResult(indicator.kind), computedAt: new Date() };
    }
  }

  /** Valeurs d'une liste d'indicateurs sur une portée, avec l'année précédente pour les indicateurs chiffrés. */
  async evaluate(
    indicators: IndicatorDefinition[],
    resolved: ResolvedScope,
    filters: ReportFilters,
    options: { refresh?: boolean; previous?: boolean } = {},
  ): Promise<IndicatorValueDto[]> {
    const { scope, years } = resolved;
    const prev = options.previous && scope.year ? previousYear(years, scope.year) : null;
    const prevScope = prev ? scopeForYear(scope, prev) : null;
    return Promise.all(
      indicators.map(async (indicator) => {
        const comparable =
          indicator.kind === 'metric' && indicator.filters.includes('academicYearId');
        const [current, before] = await Promise.all([
          this.compute(indicator, scope, options.refresh ?? false),
          comparable && prevScope ? this.compute(indicator, prevScope, false) : null,
        ]);
        return {
          code: indicator.code,
          label: indicator.label,
          description: indicator.description,
          unit: indicator.unit,
          chart: indicator.chart ?? null,
          href: indicator.href ?? null,
          result: current.result,
          previous:
            before && prev && before.result.kind === 'metric'
              ? { yearName: prev.name, value: before.result.value }
              : null,
          ignoredFilters: ignoredFilters(indicator, filters),
          computedAt: current.computedAt.toISOString(),
        };
      }),
    );
  }

  private ofCategory(category: ReportCategory): IndicatorDefinition[] {
    return this.visible().filter((i) => i.category === category && i.inReports !== false);
  }

  async report(
    category: ReportCategory,
    filters: ReportFilters,
    refresh = false,
  ): Promise<ReportDto> {
    const indicators = this.ofCategory(category);
    if (indicators.length === 0) throw this.forbidden();
    const resolved = await this.resolve(filters);
    return {
      category,
      scope: resolved.dto,
      indicators: await this.evaluate(indicators, resolved, filters, { refresh, previous: true }),
      computedAt: new Date().toISOString(),
    };
  }

  /** Comparatif annuel des indicateurs chiffrés d'une catégorie (de 2 à 6 années, de la plus ancienne). */
  async compare(query: CompareQuery): Promise<CompareDto> {
    const indicators = this.ofCategory(query.category).filter(
      (i) => i.kind === 'metric' && i.filters.includes('academicYearId'),
    );
    if (indicators.length === 0) throw this.forbidden();
    const { category, refresh } = query;
    const resolved = await this.resolve({
      campusId: query.campusId,
      programId: query.programId,
      levelId: query.levelId,
      from: query.from,
      to: query.to,
    });
    const chosen = query.years.map((id) => {
      const year = resolved.years.find((y) => y.id === id);
      if (!year) throw notFound('Année académique introuvable.');
      return year;
    });
    chosen.sort((a, b) => a.startDate.localeCompare(b.startDate));
    // Sans année de référence, la période choisie s'applique telle quelle à chaque année.
    const base: IndicatorScope = resolved.scope.year
      ? resolved.scope
      : { ...resolved.scope, year: chosen[0]! };
    const columns = await Promise.all(
      chosen.map(async (year) => {
        const scope = scopeForYear(base, year);
        return Promise.all(indicators.map((i) => this.compute(i, scope, refresh ?? false)));
      }),
    );
    return {
      category,
      years: chosen.map((y) => ({ id: y.id, name: y.name })),
      scope: {
        campus: resolved.dto.campus,
        program: resolved.dto.program,
        level: resolved.dto.level,
      },
      rows: indicators.map((indicator, k) => ({
        code: indicator.code,
        label: indicator.label,
        unit: indicator.unit,
        values: columns.map((col) => {
          const r = col[k]!.result;
          return r.kind === 'metric' ? r.value : null;
        }),
      })),
      computedAt: new Date().toISOString(),
    };
  }

  private forbidden(): ApiException {
    return new ApiException(
      HttpStatus.FORBIDDEN,
      'FORBIDDEN',
      'Vous n’avez pas accès à ce rapport.',
    );
  }
}

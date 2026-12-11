import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import {
  computeResults,
  GRADING_PRESETS,
  GradingInputError,
  type GradingConfig,
  type GradingResult,
} from '@educore/shared';
import {
  gradingConfigSchema,
  type GradingPresetDto,
  type GradingRuleDetail,
  type GradingRuleDto,
  type GradingRuleInput,
  type GradingRuleListQuery,
  type GradingSimulationInput,
  type ResolvedGradingRule,
  type ResolveGradingRuleQuery,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
  notFound,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { AcademicYearsService } from '../institution/academic-years.service';
import { AcademicsEvents } from './academics.events';
import { GradingRulesRepository, ruleInclude, type RuleKey } from './grading-rules.repository';
import { StructureService } from './structure.service';

type RuleRow = Prisma.GradingRuleGetPayload<{ include: typeof ruleInclude }>;

/** Ordre de priorité : la règle la plus précise l'emporte. */
const PRIORITY: { scope: RuleRow['scope']; withYear: boolean; label: string }[] = [
  { scope: 'program', withYear: true, label: 'Formation, pour cette année' },
  { scope: 'program', withYear: false, label: 'Formation' },
  { scope: 'degree', withYear: true, label: 'Diplôme, pour cette année' },
  { scope: 'degree', withYear: false, label: 'Diplôme' },
  { scope: 'institution', withYear: true, label: 'Établissement, pour cette année' },
  { scope: 'institution', withYear: false, label: 'Établissement' },
];

/**
 * Règles de calcul des notes (PRD §4.4), paramétrées en base et versionnées. Le calcul lui-même est le moteur pur
 * de `@educore/shared` (grading), réutilisé par le simulateur et par les délibérations (module 13).
 */
@Injectable()
export class GradingRulesService {
  constructor(
    private readonly repository: GradingRulesRepository,
    private readonly structure: StructureService,
    private readonly years: AcademicYearsService,
    private readonly audit: AuditService,
  ) {}

  presets(): GradingPresetDto[] {
    return Object.entries(GRADING_PRESETS).map(([key, p]) => ({
      key,
      label: p.label,
      description: p.description,
      config: p.config as GradingConfig,
    }));
  }

  async list(query: GradingRuleListQuery): Promise<GradingRuleDto[]> {
    const rows = await this.repository.listCurrent(query);
    return this.dtos(rows);
  }

  async get(id: string): Promise<GradingRuleDetail> {
    const row = await this.rule(id);
    const history = (await this.repository.history(keyOf(row))).filter((h) => h.id !== row.id);
    const [dto, ...rest] = await this.dtos([row, ...history]);
    return { ...dto!, history: rest };
  }

  /**
   * Enregistre une règle : version 1 si la portée n'en a pas, sinon nouvelle version (la précédente est close et
   * conservée). Deux enregistrements simultanés ne peuvent pas créer la même version (index unique).
   */
  async save(input: GradingRuleInput): Promise<GradingRuleDetail> {
    const key: RuleKey = {
      scope: input.scope,
      degreeId: input.scope === 'degree' ? (input.degreeId ?? null) : null,
      programId: input.scope === 'program' ? (input.programId ?? null) : null,
      academicYearId: input.academicYearId ?? null,
    };
    if (key.degreeId) await this.structure.degree(key.degreeId);
    if (key.programId) await this.structure.program(key.programId);
    if (key.academicYearId) await this.years.get(key.academicYearId);
    try {
      const row = await this.repository.createVersion({
        ...key,
        institutionId: currentInstitutionId(),
        name: input.name,
        config: input.config as unknown as Prisma.InputJsonValue,
        changeNote: input.changeNote ?? null,
        createdById: currentUserId(),
      });
      await this.audit.log({
        action:
          row.version === 1
            ? AcademicsEvents.gradingRuleCreated
            : AcademicsEvents.gradingRuleVersioned,
        entity: 'grading_rule',
        entityId: row.id,
        after: { ...key, name: input.name, version: row.version, changeNote: input.changeNote },
      });
      return this.get(row.id);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict(
          'RULE_CONCURRENT_UPDATE',
          'Cette règle vient d’être modifiée par quelqu’un d’autre : rechargez-la puis recommencez.',
        );
      }
      throw error;
    }
  }

  /** Retire la version en vigueur : la portée n'a plus de règle propre (la règle plus générale s'applique). */
  async retire(id: string): Promise<GradingRuleDetail> {
    const row = await this.rule(id);
    if (row.supersededAt) {
      throw conflict('RULE_SUPERSEDED', 'Cette version n’est plus en vigueur.');
    }
    await this.repository.retire(id);
    await this.audit.log({
      action: AcademicsEvents.gradingRuleRetired,
      entity: 'grading_rule',
      entityId: id,
      before: { ...keyOf(row), version: row.version },
    });
    return this.get(id);
  }

  /** Règle applicable à une formation pour une année : la plus précise parmi celles en vigueur. */
  async resolve(query: ResolveGradingRuleQuery): Promise<ResolvedGradingRule> {
    const program = await this.structure.program(query.programId);
    const rows = await this.repository.candidates(
      program.id,
      program.degreeId,
      query.academicYearId ?? null,
    );
    for (const p of PRIORITY) {
      const match = rows.find(
        (r) => r.scope === p.scope && (r.academicYearId !== null) === p.withYear,
      );
      if (match) {
        const [dto] = await this.dtos([match]);
        return { rule: dto!, source: p.label };
      }
    }
    return { rule: null, source: null };
  }

  /** Calcul sur des notes fictives : rien n'est enregistré. */
  simulate(input: GradingSimulationInput): GradingResult {
    try {
      return computeResults(input.config, input);
    } catch (error) {
      if (error instanceof GradingInputError) {
        throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, 'INVALID_MARK', error.message, {
          subjectId: error.subjectId,
        });
      }
      throw error;
    }
  }

  private async rule(id: string): Promise<RuleRow> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Règle de calcul introuvable.');
    return row;
  }

  private async dtos(rows: RuleRow[]): Promise<GradingRuleDto[]> {
    const names = await this.repository.userNames(
      rows.map((r) => r.createdById).filter((id): id is string => id !== null),
    );
    return rows.map((r) => ({
      id: r.id,
      scope: r.scope,
      degreeId: r.degreeId,
      degreeName: r.degree?.name ?? null,
      programId: r.programId,
      programName: r.program?.name ?? null,
      academicYearId: r.academicYearId,
      academicYearName: r.academicYear?.name ?? null,
      name: r.name,
      version: r.version,
      // Les versions enregistrées ont été validées à l'écriture ; on revalide pour ne jamais servir un format inconnu.
      config: gradingConfigSchema.parse(r.config),
      changeNote: r.changeNote,
      supersededAt: r.supersededAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      createdByName: r.createdById ? (names.get(r.createdById) ?? null) : null,
    }));
  }
}

function keyOf(row: RuleRow): RuleKey {
  return {
    scope: row.scope,
    degreeId: row.degreeId,
    programId: row.programId,
    academicYearId: row.academicYearId,
  };
}

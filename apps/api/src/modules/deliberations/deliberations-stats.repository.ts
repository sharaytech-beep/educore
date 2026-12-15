import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import { classFilters, type IndicatorScope } from '../../core/workspace/indicators';

/** Décisions comptées comme une réussite (année ou période validée) ou comme un échec. */
export const SUCCESS_DECISIONS = ['admitted', 'conditional'] as const;
export const FAILURE_DECISIONS = ['adjourned', 'repeat'] as const;

/**
 * Agrégats des résultats officiels pour le reporting (module 18) : seules les délibérations validées ou
 * publiées comptent. Pour chaque classe, la délibération de référence est l'annuelle si elle existe, sinon la
 * dernière période ; pour chaque étudiant, la session de rattrapage remplace la session normale (D-81).
 */
@Injectable()
export class DeliberationsStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private query<T>(sql: Prisma.Sql): Promise<T[]> {
    return this.prisma.tx((tx) => tx.$queryRaw<T[]>(sql));
  }

  /** CTE « res » : un résultat décidé par étudiant et par classe (délibération de référence). */
  private reference(scope: IndicatorScope): Prisma.Sql {
    return Prisma.sql`
      WITH d AS (
        SELECT d.id, d.class_id, d.kind, d.period_index, d.session
          FROM deliberations d
          JOIN classes c ON c.id = d.class_id
         WHERE d.institution_id = ${scope.institutionId}::uuid
           AND d.academic_year_id = ${scope.year!.id}::uuid
           AND d.deleted_at IS NULL
           AND d.status IN ('validated', 'published')
           ${classFilters(scope)}
      ), ref AS (
        SELECT DISTINCT ON (class_id) class_id, kind, period_index
          FROM d
         ORDER BY class_id, (kind = 'year') DESC, period_index DESC NULLS LAST
      ), res AS (
        SELECT DISTINCT ON (d.class_id, r.student_id)
               d.class_id, ref.kind, ref.period_index, r.student_id,
               COALESCE(r.final_average, r.average) AS average, r.decision::text AS decision
          FROM d
          JOIN ref ON ref.class_id = d.class_id AND ref.kind = d.kind
                  AND ref.period_index IS NOT DISTINCT FROM d.period_index
          JOIN deliberation_results r ON r.deliberation_id = d.id
         WHERE r.decision <> 'pending'
         ORDER BY d.class_id, r.student_id, (d.session = 'retake') DESC
      )`;
  }

  async outcomes(scope: IndicatorScope) {
    const rows = await this.query<{ decision: string; value: bigint }>(Prisma.sql`
      ${this.reference(scope)}
      SELECT decision, count(*) AS value FROM res GROUP BY decision`);
    const by = new Map(rows.map((r) => [r.decision, Number(r.value)]));
    const sum = (codes: readonly string[]) => codes.reduce((s, c) => s + (by.get(c) ?? 0), 0);
    return {
      total: [...by.values()].reduce((s, v) => s + v, 0),
      success: sum(SUCCESS_DECISIONS),
      failure: sum(FAILURE_DECISIONS),
      retake: by.get('retake') ?? 0,
      byDecision: rows.map((r) => ({ decision: r.decision, value: Number(r.value) })),
    };
  }

  /** Périodes (semestres) validées : un résultat par étudiant, classe et période ; le rattrapage l'emporte. */
  async periodValidation(scope: IndicatorScope) {
    const [row] = await this.query<{ total: bigint; validated: bigint }>(Prisma.sql`
      WITH res AS (
        SELECT DISTINCT ON (d.class_id, d.period_index, r.student_id) r.decision
          FROM deliberations d
          JOIN classes c ON c.id = d.class_id
          JOIN deliberation_results r ON r.deliberation_id = d.id
         WHERE d.institution_id = ${scope.institutionId}::uuid
           AND d.academic_year_id = ${scope.year!.id}::uuid
           AND d.deleted_at IS NULL
           AND d.kind = 'period'
           AND d.status IN ('validated', 'published')
           AND r.decision <> 'pending'
           ${classFilters(scope)}
         ORDER BY d.class_id, d.period_index, r.student_id, (d.session = 'retake') DESC
      )
      SELECT count(*) AS total,
             count(*) FILTER (WHERE decision::text IN (${Prisma.join([...SUCCESS_DECISIONS])})) AS validated
        FROM res`);
    return { total: Number(row?.total ?? 0), validated: Number(row?.validated ?? 0) };
  }

  /** Moyenne, extrêmes et réussite par classe (délibération de référence). */
  async classAverages(scope: IndicatorScope) {
    const rows = await this.query<{
      class_id: string;
      class_name: string;
      program: string;
      level: string;
      kind: string;
      period_index: number | null;
      students: bigint;
      average: Prisma.Decimal | null;
      min: Prisma.Decimal | null;
      max: Prisma.Decimal | null;
      success: bigint;
    }>(Prisma.sql`
      ${this.reference(scope)}
      SELECT res.class_id, cl.name AS class_name, pr.name AS program, lv.name AS level,
             min(res.kind::text) AS kind, min(res.period_index) AS period_index,
             count(*) AS students, avg(res.average) AS average, min(res.average) AS min,
             max(res.average) AS max,
             count(*) FILTER (WHERE res.decision IN (${Prisma.join([...SUCCESS_DECISIONS])})) AS success
        FROM res
        JOIN classes cl ON cl.id = res.class_id
        JOIN programs pr ON pr.id = cl.program_id
        JOIN levels lv ON lv.id = cl.level_id
       GROUP BY res.class_id, cl.name, pr.name, lv.name, lv.rank
       ORDER BY pr.name, lv.rank, cl.name`);
    return rows.map((r) => ({
      classId: r.class_id,
      className: r.class_name,
      program: r.program,
      level: r.level,
      reference: r.kind === 'year' ? 'Année' : `Période ${r.period_index ?? ''}`.trim(),
      students: Number(r.students),
      average: r.average === null ? null : Number(r.average),
      min: r.min === null ? null : Number(r.min),
      max: r.max === null ? null : Number(r.max),
      success: Number(r.success),
    }));
  }
  /**
   * Étudiants formés, toutes années confondues : admis à la délibération annuelle validée du dernier niveau de
   * leur formation (le rattrapage remplace la session normale), par campus de la classe.
   */
  async trained(scope: IndicatorScope) {
    const rows = await this.query<{ key: string; label: string; value: bigint }>(Prisma.sql`
      WITH res AS (
        SELECT DISTINCT ON (d.class_id, r.student_id) r.student_id, r.decision, c.campus_id
          FROM deliberations d
          JOIN classes c ON c.id = d.class_id
          JOIN levels lv ON lv.id = c.level_id
          JOIN deliberation_results r ON r.deliberation_id = d.id
         WHERE d.institution_id = ${scope.institutionId}::uuid
           AND d.deleted_at IS NULL
           AND d.kind = 'year'
           AND d.status IN ('validated', 'published')
           AND lv.rank >= (SELECT max(l2.rank) FROM levels l2
                            WHERE l2.program_id = c.program_id AND l2.deleted_at IS NULL)
           ${classFilters(scope)}
         ORDER BY d.class_id, r.student_id, (d.session = 'retake') DESC
      ), done AS (
        SELECT DISTINCT ON (student_id) student_id, campus_id FROM res WHERE decision = 'admitted'
      )
      SELECT COALESCE(ca.id::text, '-') AS key, COALESCE(ca.name, 'Sans campus') AS label,
             count(*) AS value
        FROM done LEFT JOIN campuses ca ON ca.id = done.campus_id
       GROUP BY 1, 2 ORDER BY 3 DESC`);
    return rows.map((r) => ({ key: r.key, label: r.label, value: Number(r.value) }));
  }
}

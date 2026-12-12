import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import { enrollmentFilters, type IndicatorScope } from '../../core/workspace/indicators';

/**
 * Agrégats des effectifs pour le reporting (module 18) : inscriptions non annulées de l'année retenue, filtrées
 * par formation, niveau et campus. Toujours bornées à l'établissement courant (en plus de la RLS).
 */
@Injectable()
export class StudentsStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private query<T>(sql: Prisma.Sql): Promise<T[]> {
    return this.prisma.tx((tx) => tx.$queryRaw<T[]>(sql));
  }

  /**
   * Inscriptions de l'année (alias e, s, c), avec les filtres ; `labels` joint aussi la formation (pr), le niveau
   * (lv) et le campus (ca) pour les libellés.
   */
  private enrolled(scope: IndicatorScope, labels = false): Prisma.Sql {
    const joins = labels
      ? Prisma.sql`
      JOIN programs pr ON pr.id = e.program_id
      JOIN levels lv ON lv.id = e.level_id
      LEFT JOIN campuses ca ON ca.id = COALESCE(e.campus_id, c.campus_id)`
      : Prisma.empty;
    return Prisma.sql`
      FROM student_enrollments e
      JOIN students s ON s.id = e.student_id AND s.deleted_at IS NULL
      LEFT JOIN classes c ON c.id = e.class_id
      ${joins}
     WHERE e.institution_id = ${scope.institutionId}::uuid
       AND e.academic_year_id = ${scope.year!.id}::uuid
       AND e.status <> 'cancelled'
       ${enrollmentFilters(scope)}`;
  }

  /** Effectifs de l'année : inscrits, actifs, nouveaux, diplômés, abandons (étudiants distincts). */
  async headcounts(scope: IndicatorScope) {
    const p = scope.period;
    const newWhere = p
      ? Prisma.sql`e.type = 'first' AND e.enrolled_on BETWEEN ${p.from}::date AND ${p.to}::date`
      : Prisma.sql`e.type = 'first'`;
    const statusEvent = (status: string) =>
      p
        ? Prisma.sql`EXISTS (SELECT 1 FROM student_status_history h
                              WHERE h.institution_id = s.institution_id AND h.student_id = s.id
                                AND h.to_status = ${status}::"StudentStatus"
                                AND h.created_at >= ${p.from}::date
                                AND h.created_at < ${p.to}::date + 1)`
        : Prisma.sql`s.status = ${status}::"StudentStatus"`;
    const [row] = await this.query<{
      enrolled: bigint;
      active: bigint;
      fresh: bigint;
      graduated: bigint;
      dropped: bigint;
      female: bigint;
      male: bigint;
    }>(Prisma.sql`
      SELECT count(DISTINCT e.student_id) AS enrolled,
             count(DISTINCT e.student_id) FILTER (WHERE s.status = 'active' AND e.status = 'active') AS active,
             count(DISTINCT e.student_id) FILTER (WHERE ${newWhere}) AS fresh,
             count(DISTINCT e.student_id) FILTER (WHERE ${statusEvent('graduated')}) AS graduated,
             count(DISTINCT e.student_id) FILTER (WHERE ${statusEvent('dropped_out')}) AS dropped,
             count(DISTINCT e.student_id) FILTER (WHERE s.sex = 'F') AS female,
             count(DISTINCT e.student_id) FILTER (WHERE s.sex = 'M') AS male
      ${this.enrolled(scope)}`);
    return {
      enrolled: Number(row?.enrolled ?? 0),
      active: Number(row?.active ?? 0),
      fresh: Number(row?.fresh ?? 0),
      graduated: Number(row?.graduated ?? 0),
      dropped: Number(row?.dropped ?? 0),
      female: Number(row?.female ?? 0),
      male: Number(row?.male ?? 0),
    };
  }

  /** Étudiants distincts par formation, niveau, sexe ou campus. */
  async breakdown(scope: IndicatorScope, by: 'program' | 'level' | 'sex' | 'campus') {
    const from = this.enrolled(scope, true);
    const select = {
      program: Prisma.sql`SELECT pr.id::text AS key, pr.name AS label, count(DISTINCT e.student_id) AS value,
                                 0 AS ord ${from} GROUP BY pr.id, pr.name`,
      level: Prisma.sql`SELECT lv.name AS key, lv.name AS label, count(DISTINCT e.student_id) AS value,
                               min(lv.rank) AS ord ${from} GROUP BY lv.name`,
      sex: Prisma.sql`SELECT COALESCE(s.sex, '-') AS key,
                             CASE s.sex WHEN 'F' THEN 'Femmes' WHEN 'M' THEN 'Hommes' ELSE 'Non renseigné' END
                               AS label,
                             count(DISTINCT e.student_id) AS value, 0 AS ord ${from} GROUP BY s.sex`,
      campus: Prisma.sql`SELECT COALESCE(ca.id::text, '-') AS key, COALESCE(ca.name, 'Sans campus') AS label,
                                count(DISTINCT e.student_id) AS value, 0 AS ord ${from} GROUP BY ca.id, ca.name`,
    }[by];
    const rows = await this.query<{ key: string; label: string; value: bigint; ord: number }>(
      Prisma.sql`SELECT * FROM (${select}) t ORDER BY ord, value DESC, label`,
    );
    return rows.map((r) => ({ key: r.key, label: r.label, value: Number(r.value) }));
  }

  /** Bornes des dates d'inscription de l'année (pour la courbe des inscriptions). */
  async enrollmentRange(scope: IndicatorScope) {
    const [row] = await this.query<{ first: Date | null; last: Date | null }>(Prisma.sql`
      SELECT min(e.enrolled_on) AS first, max(e.enrolled_on) AS last ${this.enrolled(scope)}`);
    return row?.first && row.last
      ? { from: row.first.toISOString().slice(0, 10), to: row.last.toISOString().slice(0, 10) }
      : null;
  }

  /** Inscriptions (premières et réinscriptions) par mois de la date d'inscription. */
  async enrollmentsByMonth(scope: IndicatorScope, from: string, to: string) {
    const rows = await this.query<{ period: string; value: bigint }>(Prisma.sql`
      SELECT to_char(date_trunc('month', e.enrolled_on), 'YYYY-MM') AS period, count(*) AS value
      ${this.enrolled(scope)}
        AND e.is_secondary = false
        AND e.enrolled_on BETWEEN ${from}::date AND ${to}::date
      GROUP BY 1 ORDER BY 1`);
    return rows.map((r) => ({ period: r.period, value: Number(r.value) }));
  }

  /** Dernières premières inscriptions de l'année. */
  async latestNew(scope: IndicatorScope, take: number) {
    return this.query<{
      id: string;
      student_id: string;
      first_name: string;
      last_name: string;
      matricule: string;
      program: string;
      level: string;
      enrolled_on: Date;
    }>(Prisma.sql`
      SELECT e.id, s.id AS student_id, s.first_name, s.last_name, s.matricule,
             pr.name AS program, lv.name AS level, e.enrolled_on
      ${this.enrolled(scope, true)}
        AND e.type = 'first'
      ORDER BY e.enrolled_on DESC, e.created_at DESC
      LIMIT ${take}`);
  }
}

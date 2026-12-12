import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import { classFilters, type IndicatorScope } from '../../core/workspace/indicators';

/**
 * Agrégats des présences pour le reporting (module 18) : lignes d'appel des séances de l'année (filtrées par la
 * classe et, si elle est choisie, par la période). Présent ou en retard compte comme présent.
 */
@Injectable()
export class AttendanceStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private query<T>(sql: Prisma.Sql): Promise<T[]> {
    return this.prisma.tx((tx) => tx.$queryRaw<T[]>(sql));
  }

  private records(scope: IndicatorScope, labels = false): Prisma.Sql {
    const period = scope.period
      ? Prisma.sql`AND s.starts_at >= ${scope.period.from}::date
                   AND s.starts_at < ${scope.period.to}::date + 1`
      : Prisma.empty;
    return Prisma.sql`
      FROM attendance_records r
      JOIN attendance_sessions s ON s.id = r.attendance_session_id
      JOIN classes c ON c.id = s.class_id
      ${labels ? Prisma.sql`JOIN programs pr ON pr.id = c.program_id` : Prisma.empty}
     WHERE s.institution_id = ${scope.institutionId}::uuid
       AND s.academic_year_id = ${scope.year!.id}::uuid
       ${period}
       ${classFilters(scope)}`;
  }

  async totals(scope: IndicatorScope) {
    const [row] = await this.query<{
      total: bigint;
      present: bigint;
      absent: bigint;
      excused: bigint;
      late: bigint;
    }>(Prisma.sql`
      SELECT count(*) AS total,
             count(*) FILTER (WHERE r.status IN ('present', 'late')) AS present,
             count(*) FILTER (WHERE r.status = 'absent') AS absent,
             count(*) FILTER (WHERE r.status = 'excused') AS excused,
             count(*) FILTER (WHERE r.status = 'late') AS late
      ${this.records(scope)}`);
    return {
      total: Number(row?.total ?? 0),
      present: Number(row?.present ?? 0),
      absent: Number(row?.absent ?? 0),
      excused: Number(row?.excused ?? 0),
      late: Number(row?.late ?? 0),
    };
  }

  /** Taux de présence par mois (Africa/Dakar). */
  async byMonth(scope: IndicatorScope) {
    const rows = await this.query<{ period: string; total: bigint; present: bigint }>(Prisma.sql`
      SELECT to_char(date_trunc('month', s.starts_at AT TIME ZONE 'Africa/Dakar'), 'YYYY-MM') AS period,
             count(*) AS total, count(*) FILTER (WHERE r.status IN ('present', 'late')) AS present
      ${this.records(scope)}
      GROUP BY 1 ORDER BY 1`);
    return rows.map((r) => ({
      period: r.period,
      total: Number(r.total),
      present: Number(r.present),
    }));
  }

  async byClass(scope: IndicatorScope) {
    const rows = await this.query<{
      name: string;
      program: string;
      sessions: bigint;
      total: bigint;
      present: bigint;
      absent: bigint;
      excused: bigint;
    }>(Prisma.sql`
      SELECT c.name, pr.name AS program, count(DISTINCT s.id) AS sessions, count(*) AS total,
             count(*) FILTER (WHERE r.status IN ('present', 'late')) AS present,
             count(*) FILTER (WHERE r.status = 'absent') AS absent,
             count(*) FILTER (WHERE r.status = 'excused') AS excused
      ${this.records(scope, true)}
      GROUP BY c.id, c.name, pr.name
      ORDER BY pr.name, c.name`);
    return rows.map((r) => ({
      name: r.name,
      program: r.program,
      sessions: Number(r.sessions),
      total: Number(r.total),
      present: Number(r.present),
      absent: Number(r.absent),
      excused: Number(r.excused),
    }));
  }
}

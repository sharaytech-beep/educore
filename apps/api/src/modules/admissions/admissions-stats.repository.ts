import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import type { IndicatorScope } from '../../core/workspace/indicators';

/** Statuts d'une candidature déposée qui attend encore une décision. */
export const PENDING_APPLICATION_STATUSES = [
  'submitted',
  'pending_payment',
  'under_review',
  'incomplete',
  'shortlisted',
] as const;

/**
 * Agrégats des candidatures pour le reporting (module 18) : candidatures déposées (hors brouillons) des
 * campagnes de l'année retenue, filtrées par formation et niveau demandés et par date de dépôt.
 */
@Injectable()
export class AdmissionsStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  private query<T>(sql: Prisma.Sql): Promise<T[]> {
    return this.prisma.tx((tx) => tx.$queryRaw<T[]>(sql));
  }

  private applications(scope: IndicatorScope, labels = false): Prisma.Sql {
    const filters: Prisma.Sql[] = [];
    if (scope.programId) filters.push(Prisma.sql`a.program_id = ${scope.programId}::uuid`);
    if (scope.levelId) filters.push(Prisma.sql`a.level_id = ${scope.levelId}::uuid`);
    if (scope.period) {
      filters.push(
        Prisma.sql`a.submitted_at >= ${scope.period.from}::date AND a.submitted_at < ${scope.period.to}::date + 1`,
      );
    }
    return Prisma.sql`
      FROM applications a
      JOIN admission_campaigns k ON k.id = a.campaign_id
      ${labels ? Prisma.sql`LEFT JOIN programs pr ON pr.id = a.program_id` : Prisma.empty}
     WHERE a.institution_id = ${scope.institutionId}::uuid
       AND k.academic_year_id = ${scope.year!.id}::uuid
       AND a.deleted_at IS NULL
       AND a.status <> 'draft'
       ${filters.length ? Prisma.sql`AND ${Prisma.join(filters, ' AND ')}` : Prisma.empty}`;
  }

  async counts(scope: IndicatorScope) {
    const [row] = await this.query<{
      total: bigint;
      pending: bigint;
      accepted: bigint;
      decided: bigint;
    }>(Prisma.sql`
      SELECT count(*) FILTER (WHERE a.status <> 'cancelled') AS total,
             count(*) FILTER (WHERE a.status::text IN (${Prisma.join([...PENDING_APPLICATION_STATUSES])})) AS pending,
             count(*) FILTER (WHERE a.status = 'accepted') AS accepted,
             count(*) FILTER (WHERE a.status IN ('accepted', 'refused', 'waitlisted')) AS decided
      ${this.applications(scope)}`);
    return {
      total: Number(row?.total ?? 0),
      pending: Number(row?.pending ?? 0),
      accepted: Number(row?.accepted ?? 0),
      decided: Number(row?.decided ?? 0),
    };
  }

  async byStatus(scope: IndicatorScope) {
    const rows = await this.query<{ status: string; value: bigint }>(Prisma.sql`
      SELECT a.status::text AS status, count(*) AS value ${this.applications(scope)}
      GROUP BY a.status ORDER BY 2 DESC`);
    return rows.map((r) => ({ status: r.status, value: Number(r.value) }));
  }

  async byProgram(scope: IndicatorScope) {
    const rows = await this.query<{ key: string; label: string; value: bigint }>(Prisma.sql`
      SELECT COALESCE(pr.id::text, '-') AS key, COALESCE(pr.name, 'Formation non choisie') AS label,
             count(*) AS value
      ${this.applications(scope, true)} AND a.status <> 'cancelled'
      GROUP BY pr.id, pr.name ORDER BY 3 DESC, 2`);
    return rows.map((r) => ({ key: r.key, label: r.label, value: Number(r.value) }));
  }

  /** Candidatures déposées par mois de dépôt (AAAA-MM). */
  async byMonth(scope: IndicatorScope) {
    const rows = await this.query<{ period: string; value: bigint }>(Prisma.sql`
      SELECT to_char(date_trunc('month', a.submitted_at AT TIME ZONE 'Africa/Dakar'), 'YYYY-MM') AS period,
             count(*) AS value
      ${this.applications(scope)} AND a.status <> 'cancelled' AND a.submitted_at IS NOT NULL
      GROUP BY 1 ORDER BY 1`);
    return rows.map((r) => ({ period: r.period, value: Number(r.value) }));
  }

  /** Dernières décisions validées (admissions, refus, listes d'attente). */
  latestDecisions(take: number) {
    return this.prisma.db.admissionDecision.findMany({
      where: { validatedAt: { not: null }, supersededAt: null },
      orderBy: { validatedAt: 'desc' },
      take,
      select: {
        id: true,
        decision: true,
        validatedAt: true,
        application: {
          select: {
            id: true,
            number: true,
            firstName: true,
            lastName: true,
            program: { select: { name: true } },
          },
        },
      },
    });
  }
}

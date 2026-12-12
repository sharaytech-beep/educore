import { Injectable } from '@nestjs/common';
import { Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';
import { classFilters, type IndicatorScope } from '../../core/workspace/indicators';

/**
 * Agrégats des moyennes de matière pour le reporting (module 18), lus dans le cache des moyennes calculées par le
 * moteur (D-50) : une ligne par étudiant, classe et matière.
 */
@Injectable()
export class GradesStatsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async subjectAverages(scope: IndicatorScope) {
    const rows = await this.prisma.tx((tx) =>
      tx.$queryRaw<
        {
          code: string;
          name: string;
          students: bigint;
          average: Prisma.Decimal | null;
          min: Prisma.Decimal | null;
          max: Prisma.Decimal | null;
          validated: bigint;
        }[]
      >(Prisma.sql`
        SELECT su.code, su.name, count(*) AS students, avg(sa.average) AS average,
               min(sa.average) AS min, max(sa.average) AS max,
               count(*) FILTER (WHERE sa.status = 'validated') AS validated
          FROM subject_averages sa
          JOIN classes c ON c.id = sa.class_id
          JOIN subjects su ON su.id = sa.subject_id
         WHERE sa.institution_id = ${scope.institutionId}::uuid
           AND sa.academic_year_id = ${scope.year!.id}::uuid
           AND sa.average IS NOT NULL
           ${classFilters(scope)}
         GROUP BY su.id, su.code, su.name
         ORDER BY su.name`),
    );
    return rows.map((r) => ({
      code: r.code,
      name: r.name,
      students: Number(r.students),
      average: r.average === null ? null : Number(r.average),
      min: r.min === null ? null : Number(r.min),
      max: r.max === null ? null : Number(r.max),
      validated: Number(r.validated),
    }));
  }
}

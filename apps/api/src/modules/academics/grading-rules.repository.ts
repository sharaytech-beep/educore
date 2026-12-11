import { Injectable } from '@nestjs/common';
import type { GradingRuleScope, Prisma } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

export const ruleInclude = {
  degree: { select: { name: true } },
  program: { select: { name: true } },
  academicYear: { select: { name: true } },
} satisfies Prisma.GradingRuleInclude;

export interface RuleKey {
  scope: GradingRuleScope;
  degreeId: string | null;
  programId: string | null;
  academicYearId: string | null;
}

/** Règles de calcul versionnées : une version ne se modifie jamais (garanti aussi par un trigger PostgreSQL). */
@Injectable()
export class GradingRulesRepository {
  constructor(private readonly prisma: PrismaService) {}

  listCurrent(filter: { degreeId?: string; programId?: string }) {
    return this.prisma.db.gradingRule.findMany({
      where: {
        supersededAt: null,
        ...(filter.degreeId ? { degreeId: filter.degreeId } : {}),
        ...(filter.programId ? { programId: filter.programId } : {}),
      },
      orderBy: [{ scope: 'asc' }, { name: 'asc' }],
      include: ruleInclude,
    });
  }

  find(id: string) {
    return this.prisma.db.gradingRule.findFirst({ where: { id }, include: ruleInclude });
  }

  history(key: RuleKey) {
    return this.prisma.db.gradingRule.findMany({
      where: key,
      orderBy: [{ version: 'desc' }],
      include: ruleInclude,
    });
  }

  /** Nouvelle version : clôt la version en vigueur et crée la suivante, dans une transaction. */
  createVersion(data: Omit<Prisma.GradingRuleUncheckedCreateInput, 'version'> & RuleKey) {
    return this.prisma.tx(async (tx) => {
      const key: RuleKey = {
        scope: data.scope,
        degreeId: data.degreeId,
        programId: data.programId,
        academicYearId: data.academicYearId,
      };
      const last = await tx.gradingRule.aggregate({ where: key, _max: { version: true } });
      await tx.gradingRule.updateMany({
        where: { ...key, supersededAt: null },
        data: { supersededAt: new Date() },
      });
      return tx.gradingRule.create({
        data: { ...data, version: (last._max.version ?? 0) + 1 },
        include: ruleInclude,
      });
    });
  }

  retire(id: string) {
    return this.prisma.db.gradingRule.update({
      where: { id },
      data: { supersededAt: new Date() },
      include: ruleInclude,
    });
  }

  /** Règles en vigueur applicables à une formation (formation, diplôme, établissement ; année ou toutes). */
  candidates(programId: string, degreeId: string, academicYearId: string | null) {
    return this.prisma.db.gradingRule.findMany({
      where: {
        supersededAt: null,
        OR: [
          { scope: 'program', programId },
          { scope: 'degree', degreeId },
          { scope: 'institution' },
        ],
        AND: [{ OR: [{ academicYearId: null }, ...(academicYearId ? [{ academicYearId }] : [])] }],
      },
      include: ruleInclude,
    });
  }

  async userNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const users = await this.prisma.db.user.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, firstName: true, lastName: true },
    });
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
  }
}

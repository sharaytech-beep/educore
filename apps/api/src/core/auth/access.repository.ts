import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface MembershipRow {
  institutionId: string;
  name: string;
  slug: string;
  status: 'invited' | 'active' | 'disabled';
  logoFileId: string | null;
  emblemFileId: string | null;
  brandPrimaryColor: string | null;
  brandAccentColor: string | null;
}

export interface ExceptionalAccessRow {
  grantId: string;
  institutionId: string;
  expiresAt: Date;
}

/**
 * Accès d'un utilisateur aux établissements et permissions.
 * Avant le choix d'un établissement, seules les fonctions SQL d'accès contrôlé (SECURITY DEFINER) sont utilisées.
 */
@Injectable()
export class AccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Établissements dont l'utilisateur est membre (tous statuts), établissements actifs et non supprimés. */
  memberships(userId: string): Promise<MembershipRow[]> {
    return this.prisma.db.$queryRaw<MembershipRow[]>`
      SELECT m.institution_id AS "institutionId", i.name, i.slug, m.status::text AS status,
             i.logo_file_id AS "logoFileId", i.emblem_file_id AS "emblemFileId", i.brand_primary_color AS "brandPrimaryColor",
             i.brand_accent_color AS "brandAccentColor"
      FROM educore_user_memberships(${userId}::uuid) m
      JOIN institutions i ON i.id = m.institution_id
      WHERE i.deleted_at IS NULL AND i.status = 'active'
      ORDER BY i.name`;
  }

  async hasSensitiveRole(userId: string): Promise<boolean> {
    const rows = await this.prisma.db.$queryRaw<{ sensitive: boolean }[]>`
      SELECT educore_user_has_sensitive_role(${userId}::uuid) AS sensitive`;
    return rows[0]?.sensitive === true;
  }

  activeExceptionalAccess(userId: string): Promise<ExceptionalAccessRow[]> {
    return this.prisma.db.$queryRaw<ExceptionalAccessRow[]>`
      SELECT g.grant_id AS "grantId", g.institution_id AS "institutionId", g.expires_at AS "expiresAt"
      FROM educore_active_exceptional_access(${userId}::uuid) g
      JOIN institutions i ON i.id = g.institution_id
      WHERE i.deleted_at IS NULL AND i.status = 'active'`;
  }

  findInstitutions(ids: string[]) {
    return this.prisma.db.institution.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        logoFileId: true,
        emblemFileId: true,
        brandPrimaryColor: true,
        brandAccentColor: true,
      },
    });
  }

  findActiveInstitution(id: string) {
    return this.prisma.db.institution.findFirst({
      where: { id, deletedAt: null, status: 'active' },
      select: { id: true, name: true, slug: true },
    });
  }

  /** Codes des permissions de l'utilisateur dans l'établissement courant (contexte requis). */
  /** Codes des modules désactivés par l'établissement courant ou en maintenance (une seule requête). */
  async disabledModules(institutionId: string): Promise<string[]> {
    const [maintenance, disabled] = await Promise.all([
      this.prisma.db.module.findMany({ where: { status: 'maintenance' }, select: { code: true } }),
      this.prisma.db.institutionModule.findMany({
        where: { institutionId, enabled: false },
        select: { moduleCode: true },
      }),
    ]);
    return [...maintenance.map((m) => m.code), ...disabled.map((m) => m.moduleCode)];
  }

  async permissionCodes(userId: string): Promise<string[]> {
    const assignments = await this.prisma.db.userRole.findMany({
      where: { userId, role: { deletedAt: null } },
      select: {
        role: { select: { permissions: { select: { permission: { select: { code: true } } } } } },
      },
    });
    return [
      ...new Set(assignments.flatMap((a) => a.role.permissions.map((p) => p.permission.code))),
    ];
  }
}

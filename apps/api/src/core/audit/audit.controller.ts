import { Controller, Get, Query } from '@nestjs/common';
import {
  auditActionLabel,
  auditListQuerySchema,
  type AuditListQuery,
  type AuditLogDto,
  type PaginatedResult,
} from '@educore/validation';
import { RequirePermission } from '../auth/decorators';
import { currentInstitutionId, paginated, skipTake } from '../common';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import { AuditRepository } from './audit.repository';

/** Fin de journée (borne « au » incluse) : le lendemain à 0 h, heure de Dakar (UTC). */
function dayAfter(date: string): Date {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

/** Journal d'audit de l'établissement courant, filtrable, réservé aux titulaires de audit.log.read. */
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly repository: AuditRepository) {}

  @RequirePermission('audit.log.read')
  @Get()
  async list(
    @Query(new ZodValidationPipe(auditListQuerySchema)) query: AuditListQuery,
  ): Promise<PaginatedResult<AuditLogDto>> {
    const { total, rows } = await this.repository.list(currentInstitutionId(), {
      ...skipTake(query),
      q: query.q,
      desc: query.sort !== 'createdAt',
      actorUserId: query.actorUserId,
      action: query.action,
      entityType: query.entityType,
      from: query.from ? new Date(`${query.from}T00:00:00.000Z`) : undefined,
      to: query.to ? dayAfter(query.to) : undefined,
    });
    const names = await this.repository.actorNames([
      ...new Set(rows.map((r) => r.actorUserId).filter((id): id is string => !!id)),
    ]);
    return paginated(
      rows.map((r) => ({
        id: r.id,
        action: r.action,
        label: auditActionLabel(r.action),
        entityType: r.entityType,
        entityId: r.entityId,
        actor: r.actorUserId
          ? { id: r.actorUserId, name: names.get(r.actorUserId) ?? 'Compte supprimé' }
          : null,
        before: r.before,
        after: r.after,
        ip: r.ip,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      query,
    );
  }
}

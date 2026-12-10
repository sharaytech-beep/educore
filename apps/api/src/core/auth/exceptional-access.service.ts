import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type {
  ListQuery,
  PaginatedResult,
  RequestExceptionalAccessInput,
} from '@educore/validation';
import { AuditService } from '../audit/audit.service';
import { currentContext, withTenant } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { MailService } from '../mail/mail.service';
import { exceptionalAccessMail } from '../mail/templates';
import { ExceptionalAccessRepository } from './exceptional-access.repository';

export interface ExceptionalAccessView {
  id: string;
  user: { email: string; firstName: string; lastName: string };
  reason: string;
  startsAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  active: boolean;
}

/**
 * Accès exceptionnel du Super Admin aux données d'un établissement (PRD §3.1) :
 * motivé, limité dans le temps (8 h au plus), en lecture seule, journalisé dans l'établissement,
 * signalé par e-mail à sa direction et révocable par elle.
 */
@Injectable()
export class ExceptionalAccessService {
  private readonly logger = new Logger(ExceptionalAccessService.name);

  constructor(
    private readonly repository: ExceptionalAccessRepository,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async request(
    input: RequestExceptionalAccessInput,
  ): Promise<{ id: string; institutionId: string; expiresAt: Date }> {
    const userId = currentContext().userId;
    if (!userId) throw new Error('Utilisateur requis.');
    const institution = await this.repository.findActiveInstitution(input.institutionId);
    if (!institution)
      throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Établissement introuvable.');

    const expiresAt = new Date(Date.now() + input.durationMinutes * 60_000);
    return withTenant(institution.id, async () => {
      const grant = await this.repository.create({
        institutionId: institution.id,
        userId,
        reason: input.reason,
        expiresAt,
      });
      await this.audit.log({
        action: 'platform.exceptional_access.granted',
        entity: 'exceptional_access_grant',
        entityId: grant.id,
        after: { userId, reason: input.reason, expiresAt },
      });
      const until = expiresAt.toLocaleString('fr-FR', {
        timeZone: 'Africa/Dakar',
        dateStyle: 'short',
        timeStyle: 'short',
      });
      for (const email of await this.repository.reviewerEmails()) {
        this.mail
          .send(exceptionalAccessMail(email, institution.name, input.reason, until))
          .catch((error: Error) =>
            this.logger.error(`Notification d'accès exceptionnel non envoyée : ${error.message}`),
          );
      }
      return { id: grant.id, institutionId: institution.id, expiresAt };
    });
  }

  async list(query: ListQuery): Promise<PaginatedResult<ExceptionalAccessView>> {
    const { total, rows } = await this.repository.list(
      (query.page - 1) * query.pageSize,
      query.pageSize,
    );
    const now = new Date();
    return {
      data: rows.map((g) => ({
        id: g.id,
        user: g.user,
        reason: g.reason,
        startsAt: g.startsAt,
        expiresAt: g.expiresAt,
        revokedAt: g.revokedAt,
        active: !g.revokedAt && g.startsAt <= now && g.expiresAt > now,
      })),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async revoke(id: string): Promise<void> {
    const userId = currentContext().userId;
    if (!userId) throw new Error('Utilisateur requis.');
    const grant = await this.repository.findById(id);
    if (!grant) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Accès introuvable.');
    if (grant.revokedAt)
      throw new ApiException(HttpStatus.CONFLICT, 'ALREADY_REVOKED', 'Cet accès est déjà révoqué.');
    await this.repository.revoke(id, userId);
    await this.audit.log({
      action: 'platform.exceptional_access.revoked',
      entity: 'exceptional_access_grant',
      entityId: id,
      before: { revokedAt: null },
      after: { revokedAt: new Date(), revokedById: userId },
    });
  }
}

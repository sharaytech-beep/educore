import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { currentContext } from '../context/request-context';
import { AuditRepository, type AuditClient } from './audit.repository';

export interface AuditEntry {
  /** Verbe au format <module>.<ressource>.<action> : auth.password.changed, users.invitation.created… */
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  /** Établissement concerné, si différent du contexte (ex. accès exceptionnel demandé hors établissement). */
  institutionId?: string | null;
  actorUserId?: string | null;
}

const SECRET_KEYS = /password|secret|token|hash|recovery/i;

/** Retire les secrets avant d'écrire un « avant / après » dans le journal. */
export function redact(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (key, v: unknown) =>
      SECRET_KEYS.test(key) ? '[masqué]' : typeof v === 'bigint' ? v.toString() : v,
    ),
  ) as Prisma.InputJsonValue;
}

/**
 * Journal d'audit (CLAUDE.md §5.7) : qui, quoi, quand, établissement, avant/après.
 * `log` écrit dans la même transaction que l'opération si un client de transaction est fourni.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly repository: AuditRepository) {}

  async log(entry: AuditEntry, client?: AuditClient): Promise<void> {
    const ctx = currentContext();
    await this.repository.insertAudit(
      {
        institutionId:
          entry.institutionId !== undefined ? entry.institutionId : (ctx.institutionId ?? null),
        actorUserId: entry.actorUserId !== undefined ? entry.actorUserId : (ctx.userId ?? null),
        action: entry.action,
        entityType: entry.entity,
        entityId: entry.entityId ?? null,
        before: redact(entry.before),
        after: redact(entry.after),
        ip: ctx.ip ?? null,
        userAgent: ctx.userAgent ?? null,
        requestId: ctx.requestId?.() ?? null,
      },
      client,
    );
  }

  /** Activité courante (connexion, déconnexion…). Une erreur d'écriture n'interrompt jamais l'opération. */
  async activity(
    action: string,
    details?: Record<string, unknown>,
    userId?: string | null,
  ): Promise<void> {
    const ctx = currentContext();
    try {
      await this.repository.insertActivity({
        institutionId: ctx.institutionId ?? null,
        userId: userId !== undefined ? userId : (ctx.userId ?? null),
        action,
        details: redact(details),
        ip: ctx.ip ?? null,
        userAgent: ctx.userAgent ?? null,
      });
    } catch (error) {
      this.logger.error(`Journal d'activité indisponible : ${(error as Error).message}`);
    }
  }
}

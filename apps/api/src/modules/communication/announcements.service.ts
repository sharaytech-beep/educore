import { HttpStatus, Injectable } from '@nestjs/common';
import type { Announcement, NotificationChannel, Prisma } from '@educore/database';
import type {
  AnnouncementDto,
  AnnouncementInput,
  AnnouncementListQuery,
  AnnouncementTargetsDto,
  ExternalChannel,
  PaginatedResult,
  WithdrawAnnouncementInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { TeachersAccess } from '../teachers/teachers.access';
import { CommunicationAudit, CommunicationPermissions as P } from './communication.permissions';
import { CommunicationRepository } from './communication.repository';
import { CommunicationService, type Recipient } from './communication.service';

/**
 * Annonces ciblées (PRD module 16 §5) : portée (établissement, campus, formation, classe) × public (étudiants,
 * tuteurs, enseignants, personnel). La notification interne part toujours ; e-mail, SMS et WhatsApp selon le choix
 * de l'auteur. L'enseignant (droit « policy ») publie seulement pour ses classes. Une annonce est retirée, jamais
 * supprimée.
 */
@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly repository: CommunicationRepository,
    private readonly communication: CommunicationService,
    private readonly access: TeachersAccess,
    private readonly audit: AuditService,
  ) {}

  async publish(input: AnnouncementInput): Promise<AnnouncementDto> {
    const institutionId = currentInstitutionId();
    const authorId = currentUserId()!;
    const scopeId = input.scope === 'institution' ? null : (input.scopeId ?? null);
    if (scopeId && !(await this.repository.scopeName(input.scope, scopeId))) {
      throw notFound('Campus, formation ou classe introuvable.');
    }
    const full = await this.access.hasFull(P.announce);
    if (!full) {
      const classes = await this.access.assignedClassIds();
      if (input.scope !== 'class' || !scopeId || !classes.includes(scopeId)) {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Vous ne pouvez publier une annonce que pour une de vos classes.',
        );
      }
      if (input.audience === 'staff') {
        throw new ApiException(
          HttpStatus.FORBIDDEN,
          'FORBIDDEN',
          'Seule l’administration publie une annonce au personnel.',
        );
      }
    }

    const recipients = await this.recipients(institutionId, input.audience, input.scope, scopeId);
    const author = (await this.repository.users([authorId]))[0];
    const authorName = author ? `${author.firstName} ${author.lastName}` : '';

    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createAnnouncement(tx, {
        institutionId,
        title: input.title,
        body: input.body,
        scope: input.scope,
        scopeId,
        audience: input.audience,
        channels: input.channels as NotificationChannel[],
        authorId,
      });
      const result = await this.communication.dispatch(tx, {
        eventKey: 'communication.announcement',
        recipients,
        values: { titre: input.title, contenu: input.body, auteur: authorName },
        link: `/communication/annonces/${created.id}`,
        sourceId: created.id,
        restrictTo: input.channels,
        forceInApp: true,
      });
      await this.repository.addAnnouncementRecipients(
        tx,
        created.id,
        institutionId,
        result.userIds,
      );
      const updated = await this.repository.setRecipientCount(tx, created.id, result.reached);
      await this.audit.log(
        {
          action: CommunicationAudit.announcementPublished,
          entity: 'announcement',
          entityId: created.id,
          after: {
            title: input.title,
            scope: input.scope,
            scopeId,
            audience: input.audience,
            channels: input.channels,
            recipients: result.reached,
            deliveries: result.deliveries,
          },
        },
        tx,
      );
      return updated;
    });
    return (await this.toDtos([row]))[0]!;
  }

  /** Destinataires de la portée et du public choisis. Le personnel n'est pas rattaché à une portée (D-72). */
  private async recipients(
    institutionId: string,
    audience: AnnouncementInput['audience'],
    scope: AnnouncementInput['scope'],
    scopeId: string | null,
  ): Promise<Recipient[]> {
    const want = (a: AnnouncementInput['audience']) => audience === 'everyone' || audience === a;
    const out: Recipient[] = [];
    if (want('students') || want('guardians')) {
      const students = await this.repository.studentAudience(
        await this.repository.scopeStudentIds(scope, scopeId),
      );
      const emails = new Map(
        (
          await this.repository.users([
            ...students.map((s) => s.userId ?? ''),
            ...students.flatMap((s) => s.guardians.map((g) => g.guardian.userId ?? '')),
          ])
        ).map((u) => [u.id, u.email]),
      );
      for (const s of students) {
        if (want('students')) {
          out.push({
            userId: s.userId,
            firstName: s.firstName,
            lastName: s.lastName,
            email: s.email ?? (s.userId ? emails.get(s.userId) : null),
            phone: s.phone,
          });
        }
        if (want('guardians')) {
          for (const { guardian: g } of s.guardians) {
            if (g.deletedAt) continue;
            out.push({
              userId: g.userId,
              firstName: g.firstName,
              lastName: g.lastName,
              email: g.email ?? (g.userId ? emails.get(g.userId) : null),
              phone: g.phone,
            });
          }
        }
      }
    }
    if (want('teachers')) {
      const teachers = await this.repository.teachers(
        await this.repository.scopeTeacherIds(scope, scopeId),
      );
      const emails = new Map(
        (await this.repository.users(teachers.map((t) => t.userId ?? ''))).map((u) => [
          u.id,
          u.email,
        ]),
      );
      for (const t of teachers) {
        out.push({
          userId: t.userId,
          firstName: t.firstName,
          lastName: t.lastName,
          email: t.email ?? (t.userId ? emails.get(t.userId) : null),
          phone: t.phone,
        });
      }
    }
    // Personnel : public « personnel », ou « tout le monde » à l'échelle de l'établissement (D-72).
    if (audience === 'staff' || (audience === 'everyone' && scope === 'institution')) {
      for (const u of await this.repository.users(
        await this.repository.staffUserIds(institutionId),
      )) {
        out.push({ userId: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email });
      }
    }
    return out;
  }

  /** Portées que l'utilisateur peut viser : toutes avec le droit complet, sinon ses classes (D-72). */
  async targets(): Promise<AnnouncementTargetsDto> {
    const full = await this.access.hasFull(P.announce);
    const options = await this.repository.targets(
      full ? null : await this.access.assignedClassIds(),
    );
    return { full, ...options };
  }

  /** Annonces publiées (gestion) : toutes avec le droit complet, sinon celles de l'auteur. */
  async manage(query: AnnouncementListQuery): Promise<PaginatedResult<AnnouncementDto>> {
    const where: Prisma.AnnouncementWhereInput = {};
    if (!(await this.access.hasFull(P.announce))) where.authorId = currentUserId()!;
    if (query.scope) where.scope = query.scope;
    if (query.withdrawn !== undefined) where.deletedAt = query.withdrawn ? { not: null } : null;
    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: 'insensitive' } },
        { body: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.announcements(where, skip, take);
    return paginated(await this.toDtos(rows), total, query);
  }

  /** Annonces reçues par l'utilisateur connecté (hors annonces retirées). */
  async received(query: AnnouncementListQuery): Promise<PaginatedResult<AnnouncementDto>> {
    const where: Prisma.AnnouncementWhereInput = {
      deletedAt: null,
      recipients: { some: { userId: currentUserId()! } },
    };
    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: 'insensitive' } },
        { body: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.announcements(where, skip, take);
    return paginated(await this.toDtos(rows), total, query);
  }

  /** Lecture : destinataire (annonce non retirée), auteur, ou titulaire du droit complet de publication. */
  async get(id: string): Promise<AnnouncementDto> {
    const row = await this.repository.announcement(id);
    if (!row) throw notFound('Annonce introuvable.');
    const userId = currentUserId()!;
    const [mine] = await this.repository.recipientRows(userId, [id]);
    const allowed =
      (mine && !row.deletedAt) ||
      row.authorId === userId ||
      (await this.access.hasFull(P.announce));
    if (!allowed) throw notFound('Annonce introuvable.');
    if (mine && !mine.readAt) await this.repository.markAnnouncementRead(userId, id);
    return (await this.toDtos([row]))[0]!;
  }

  async withdraw(id: string, input: WithdrawAnnouncementInput): Promise<AnnouncementDto> {
    const row = await this.repository.announcement(id);
    if (!row) throw notFound('Annonce introuvable.');
    const userId = currentUserId()!;
    if (row.authorId !== userId && !(await this.access.hasFull(P.announce))) {
      throw notFound('Annonce introuvable.');
    }
    if (row.deletedAt) {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'ALREADY_WITHDRAWN',
        'Cette annonce est déjà retirée.',
      );
    }
    await this.repository.withdrawAnnouncement(id, {
      deletedById: userId,
      deleteReason: input.reason,
    });
    await this.audit.log({
      action: CommunicationAudit.announcementWithdrawn,
      entity: 'announcement',
      entityId: id,
      before: { title: row.title },
      after: { reason: input.reason },
    });
    return this.get(id);
  }

  private async toDtos(rows: Announcement[]): Promise<AnnouncementDto[]> {
    const userId = currentUserId()!;
    const [authors, reads, full, scopes] = await Promise.all([
      this.repository.users(rows.map((r) => r.authorId)),
      this.repository.recipientRows(
        userId,
        rows.map((r) => r.id),
      ),
      this.access.hasFull(P.announce),
      Promise.all(rows.map((r) => this.repository.scopeName(r.scope, r.scopeId))),
    ]);
    return rows.map((r, i) => {
      const author = authors.find((a) => a.id === r.authorId);
      const read = reads.find((x) => x.announcementId === r.id);
      return {
        id: r.id,
        title: r.title,
        body: r.body,
        scope: r.scope,
        scopeId: r.scopeId,
        scopeName: scopes[i]?.name ?? null,
        audience: r.audience,
        channels: r.channels.filter((c) => c !== 'in_app') as ExternalChannel[],
        recipientCount: r.recipientCount,
        publishedAt: r.publishedAt.toISOString(),
        author: author ? `${author.firstName} ${author.lastName}` : null,
        withdrawn: r.deletedAt !== null,
        withdrawReason: r.deleteReason,
        readAt: read ? (read.readAt?.toISOString() ?? null) : null,
        can: { withdraw: !r.deletedAt && (full || r.authorId === userId) },
      };
    });
  }
}

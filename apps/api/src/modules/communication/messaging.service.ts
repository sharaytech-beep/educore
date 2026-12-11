import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  CommunicationSummaryDto,
  ContactDto,
  ConversationDetail,
  ConversationDto,
  ConversationInput,
  ListQuery,
  MessageInput,
  PaginatedResult,
} from '@educore/validation';
import {
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { TeachersAccess } from '../teachers/teachers.access';
import { CommunicationPermissions as P } from './communication.permissions';
import { CommunicationRepository, type ConversationRow } from './communication.repository';
import { CommunicationService } from './communication.service';

const excerpt = (text: string, max = 120) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/**
 * Messagerie simple (D-73). Contacts autorisés :
 *  - droit complet (administration) : tout membre actif de l'établissement ;
 *  - enseignant : le personnel et les étudiants de ses classes ;
 *  - étudiant : le personnel et ses enseignants ;
 *  - tuteur : le personnel.
 * Un participant peut toujours répondre dans sa conversation. Le contenu des messages n'est pas audité ; une
 * conversation n'est visible que de ses participants (404 sinon).
 */
@Injectable()
export class MessagingService {
  constructor(
    private readonly repository: CommunicationRepository,
    private readonly communication: CommunicationService,
    private readonly access: TeachersAccess,
  ) {}

  /** Comptes joignables par l'utilisateur courant ; null = tous les membres. */
  private async reachable(): Promise<Set<string> | null> {
    if (await this.access.hasFull(P.message)) return null;
    const userId = currentUserId()!;
    const institutionId = currentInstitutionId();
    const profiles = await this.repository.profiles(userId);
    const ids = new Set(await this.repository.staffUserIds(institutionId));
    if (profiles.teacherId) {
      for (const id of await this.repository.studentUsersOfTeacher(profiles.teacherId)) ids.add(id);
    }
    if (profiles.studentId) {
      for (const id of await this.repository.teacherUsersOfStudent(profiles.studentId)) ids.add(id);
    }
    ids.delete(userId);
    return ids;
  }

  async contacts(q: string): Promise<ContactDto[]> {
    const reachable = await this.reachable();
    const rows = await this.repository.searchMembers(
      currentInstitutionId(),
      q,
      reachable ? [...reachable] : null,
    );
    const me = currentUserId();
    return rows
      .filter((r) => r.id !== me)
      .map((r) => ({
        userId: r.id,
        name: `${r.firstName} ${r.lastName}`,
        detail: [...new Set(r.userRoles.map((ur) => ur.role.name))].join(', '),
      }));
  }

  async list(query: ListQuery): Promise<PaginatedResult<ConversationDto>> {
    const userId = currentUserId()!;
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.conversations(userId, skip, take);
    const [unread, names] = await Promise.all([
      this.repository.unreadCounts(
        userId,
        rows.map((r) => r.id),
      ),
      this.names(
        rows.flatMap((r) => [
          ...r.participants.map((p) => p.userId),
          ...r.messages.map((m) => m.senderId),
        ]),
      ),
    ]);
    return paginated(
      rows.map((r) => this.toDto(r, names, unread.get(r.id) ?? 0)),
      total,
      query,
    );
  }

  async get(id: string): Promise<ConversationDetail> {
    const userId = currentUserId()!;
    if (!(await this.repository.participation(id, userId)))
      throw notFound('Conversation introuvable.');
    const row = await this.repository.conversation(id);
    if (!row) throw notFound('Conversation introuvable.');
    await this.repository.tx((tx) => this.repository.markConversationRead(tx, id, userId));
    const names = await this.names([
      ...row.participants.map((p) => p.userId),
      ...row.messages.map((m) => m.senderId),
    ]);
    const last = row.messages[row.messages.length - 1];
    return {
      ...this.toDto({ ...row, messages: last ? [last] : [] }, names, 0),
      messages: row.messages.map((m) => ({
        id: m.id,
        senderId: m.senderId,
        senderName: names.get(m.senderId) ?? 'Utilisateur',
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  async create(input: ConversationInput): Promise<ConversationDetail> {
    const institutionId = currentInstitutionId();
    const userId = currentUserId()!;
    const wanted = [...new Set(input.participantIds)].filter((id) => id !== userId);
    if (wanted.length === 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Choisissez au moins un destinataire.',
      );
    }
    const members = new Set(await this.repository.activeMembers(institutionId, wanted));
    const reachable = await this.reachable();
    const refused = wanted.filter((id) => !members.has(id) || (reachable && !reachable.has(id)));
    if (refused.length > 0) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'CONTACT_NOT_ALLOWED',
        'Vous ne pouvez pas écrire à certains des destinataires choisis.',
        [{ path: 'participantIds', message: 'Destinataire(s) hors de vos contacts autorisés.' }],
      );
    }
    const id = await this.repository.tx(async (tx) => {
      const conversation = await this.repository.createConversation(tx, {
        institutionId,
        subject: input.subject,
        createdById: userId,
        participantIds: [userId, ...wanted],
      });
      const message = await this.repository.addMessage(tx, {
        institutionId,
        conversationId: conversation.id,
        senderId: userId,
        body: input.body,
      });
      await this.repository.touchConversation(tx, conversation.id, message.createdAt);
      await this.notify(tx, conversation.id, input.subject, input.body, wanted);
      return conversation.id;
    });
    return this.get(id);
  }

  async reply(id: string, input: MessageInput): Promise<ConversationDetail> {
    const institutionId = currentInstitutionId();
    const userId = currentUserId()!;
    if (!(await this.repository.participation(id, userId)))
      throw notFound('Conversation introuvable.');
    const row = await this.repository.conversation(id);
    if (!row) throw notFound('Conversation introuvable.');
    await this.repository.tx(async (tx) => {
      const message = await this.repository.addMessage(tx, {
        institutionId,
        conversationId: id,
        senderId: userId,
        body: input.body,
      });
      await this.repository.touchConversation(tx, id, message.createdAt);
      await this.repository.markConversationRead(tx, id, userId);
      await this.notify(
        tx,
        id,
        row.subject,
        input.body,
        row.participants.map((p) => p.userId).filter((p) => p !== userId),
      );
    });
    return this.get(id);
  }

  async summary(): Promise<CommunicationSummaryDto> {
    const userId = currentUserId()!;
    const [unreadMessages, unreadAnnouncements] = await Promise.all([
      this.repository.unreadMessages(userId),
      this.repository.unreadAnnouncements(userId),
    ]);
    return { unreadMessages, unreadAnnouncements };
  }

  private async notify(
    tx: Parameters<Parameters<CommunicationRepository['tx']>[0]>[0],
    conversationId: string,
    subject: string,
    body: string,
    userIds: string[],
  ): Promise<void> {
    const users = await this.repository.users([currentUserId()!, ...userIds], tx);
    const sender = users.find((u) => u.id === currentUserId());
    await this.communication.dispatch(tx, {
      eventKey: 'communication.message',
      recipients: users
        .filter((u) => userIds.includes(u.id))
        .map((u) => ({
          userId: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
        })),
      values: {
        expediteur: sender ? `${sender.firstName} ${sender.lastName}` : '',
        sujet: subject,
        extrait: excerpt(body),
      },
      link: `/communication/messages/${conversationId}`,
      sourceId: conversationId,
    });
  }

  private async names(ids: string[]): Promise<Map<string, string>> {
    const users = await this.repository.users(ids);
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
  }

  private toDto(row: ConversationRow, names: Map<string, string>, unread: number): ConversationDto {
    const last = row.messages[0];
    return {
      id: row.id,
      subject: row.subject,
      participants: row.participants.map((p) => ({
        userId: p.userId,
        name: names.get(p.userId) ?? 'Utilisateur',
      })),
      lastMessageAt: row.lastMessageAt.toISOString(),
      lastMessage: last
        ? { senderName: names.get(last.senderId) ?? 'Utilisateur', excerpt: excerpt(last.body) }
        : null,
      unread,
    };
  }
}

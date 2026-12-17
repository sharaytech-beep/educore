import { Injectable } from '@nestjs/common';
import type { NotificationChannel, Prisma, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient;

export const announcementInclude = {} satisfies Prisma.AnnouncementInclude;
export type AnnouncementRow = Prisma.AnnouncementGetPayload<{
  include: typeof announcementInclude;
}>;

export const conversationInclude = {
  participants: { select: { userId: true, lastReadAt: true } },
  messages: { orderBy: { createdAt: 'desc' as const }, take: 1 },
} satisfies Prisma.ConversationInclude;
export type ConversationRow = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;

/** Profil d'un étudiant et de ses tuteurs, avec les autorisations de chaque lien (finances, résultats, présences). */
const studentAudienceSelect = {
  id: true,
  firstName: true,
  lastName: true,
  matricule: true,
  email: true,
  phone: true,
  userId: true,
  guardians: {
    select: {
      canViewFinance: true,
      canViewResults: true,
      canViewAttendance: true,
      guardian: {
        select: {
          id: true,
          userId: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          deletedAt: true,
        },
      },
    },
  },
} satisfies Prisma.StudentSelect;
export type StudentAudienceRow = Prisma.StudentGetPayload<{ select: typeof studentAudienceSelect }>;

/**
 * Accès aux données du module 16. Les lectures des autres tables (étudiants, tuteurs, classes, rôles) servent
 * uniquement à calculer les destinataires et les variables des messages, toujours dans l'établissement courant.
 */
@Injectable()
export class CommunicationRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: Client) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn);
  }

  // ─── Modèles et réglages ───

  templates(client: Client = this.prisma.db) {
    return client.notificationTemplate.findMany();
  }

  templatesOf(eventKey: string, client: Client = this.prisma.db) {
    return client.notificationTemplate.findMany({ where: { eventKey } });
  }

  upsertTemplate(
    institutionId: string,
    eventKey: string,
    channel: NotificationChannel,
    data: { subject: string | null; body: string; active: boolean; updatedById: string | null },
  ) {
    return this.prisma.db.notificationTemplate.upsert({
      where: { institutionId_eventKey_channel: { institutionId, eventKey, channel } },
      create: { institutionId, eventKey, channel, ...data },
      update: data,
    });
  }

  deleteTemplate(eventKey: string, channel: NotificationChannel) {
    return this.prisma.db.notificationTemplate.deleteMany({ where: { eventKey, channel } });
  }

  settings(client: Client = this.prisma.db) {
    return client.communicationSettings.findFirst();
  }

  upsertSettings(
    institutionId: string,
    data: { signature: string | null; includeLogo: boolean; updatedById: string | null },
  ) {
    return this.prisma.db.communicationSettings.upsert({
      where: { institutionId },
      create: { institutionId, ...data },
      update: data,
    });
  }

  institution(id: string, client: Client = this.prisma.db) {
    return client.institution.findFirst({
      where: { id },
      select: { name: true, logoFileId: true, timezone: true },
    });
  }

  // ─── Préférences ───

  preferences(userIds: string[], eventKey?: string, client: Client = this.prisma.db) {
    if (userIds.length === 0) return Promise.resolve([]);
    return client.notificationPreference.findMany({
      where: { userId: { in: userIds }, ...(eventKey ? { eventKey } : {}) },
    });
  }

  async savePreferences(
    institutionId: string,
    userId: string,
    rows: { eventKey: string; channel: NotificationChannel; enabled: boolean }[],
  ): Promise<void> {
    await this.prisma.tx(async (tx) => {
      for (const r of rows) {
        await tx.notificationPreference.upsert({
          where: {
            institutionId_userId_eventKey_channel: {
              institutionId,
              userId,
              eventKey: r.eventKey,
              channel: r.channel,
            },
          },
          create: { institutionId, userId, ...r },
          update: { enabled: r.enabled },
        });
      }
    });
  }

  // ─── File d'envoi ───

  createDeliveries(tx: Client, data: Prisma.NotificationDeliveryCreateManyInput[]) {
    return tx.notificationDelivery.createMany({ data });
  }

  /** Réservation hors établissement (fonction SECURITY DEFINER limitée au verrou temporaire). */
  claim(limit: number, lockSeconds: number) {
    return this.prisma.db.$queryRaw<{ id: string; institution_id: string; attempts: number }[]>`
      SELECT * FROM educore_claim_notification_deliveries(${limit}::int, ${lockSeconds}::int)`;
  }

  delivery(id: string) {
    return this.prisma.db.notificationDelivery.findFirst({ where: { id } });
  }

  updateDelivery(id: string, data: Prisma.NotificationDeliveryUpdateInput) {
    return this.prisma.db.notificationDelivery.update({ where: { id }, data });
  }

  /** Remet en file un envoi en échec ou non envoyé ; 0 s'il n'est plus dans cet état. */
  async requeue(id: string): Promise<number> {
    const r = await this.prisma.db.notificationDelivery.updateMany({
      where: { id, status: { in: ['failed', 'skipped'] } },
      data: { status: 'pending', nextAttemptAt: new Date(), lockedUntil: null, attempts: 0 },
    });
    return r.count;
  }

  deliveries(where: Prisma.NotificationDeliveryWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.notificationDelivery.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.db.notificationDelivery.count({ where }),
    ]);
  }

  // ─── Destinataires ───

  studentAudience(studentIds: string[], client: Client = this.prisma.db) {
    if (studentIds.length === 0) return Promise.resolve([] as StudentAudienceRow[]);
    return client.student.findMany({
      where: { id: { in: studentIds }, deletedAt: null },
      select: studentAudienceSelect,
    });
  }

  users(ids: string[], client: Client = this.prisma.db) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) {
      return Promise.resolve(
        [] as { id: string; firstName: string; lastName: string; email: string }[],
      );
    }
    return client.user.findMany({
      where: { id: { in: unique }, status: 'active' },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
  }

  /** Membres actifs de l'établissement courant parmi `ids`. */
  async activeMembers(institutionId: string, ids: string[], client: Client = this.prisma.db) {
    if (ids.length === 0) return [] as string[];
    const rows = await client.userInstitution.findMany({
      where: { institutionId, userId: { in: ids }, status: 'active', user: { status: 'active' } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  /** Étudiants à inscription active d'une classe. */
  async classStudentIds(classId: string, client: Client = this.prisma.db): Promise<string[]> {
    const rows = await client.studentEnrollment.findMany({
      where: { classId, status: 'active', student: { deletedAt: null } },
      select: { studentId: true },
    });
    return [...new Set(rows.map((r) => r.studentId))];
  }

  /** Utilisateurs actifs qui détiennent `permission` en droit complet au niveau de l'établissement. */
  async usersWithPermission(
    institutionId: string,
    permission: string,
    client: Client = this.prisma.db,
  ): Promise<string[]> {
    const rows = await client.userRole.findMany({
      where: {
        scopeType: 'institution',
        role: {
          deletedAt: null,
          permissions: { some: { grant: 'full', permission: { code: permission } } },
        },
        user: {
          status: 'active',
          memberships: { some: { institutionId, status: 'active' } },
        },
      },
      select: { userId: true },
    });
    return [...new Set(rows.map((r) => r.userId))];
  }

  teachers(teacherIds: string[], client: Client = this.prisma.db) {
    if (teacherIds.length === 0) return Promise.resolve([]);
    return client.teacher.findMany({
      where: { id: { in: teacherIds }, deletedAt: null, archivedAt: null },
      select: { id: true, userId: true, firstName: true, lastName: true, email: true, phone: true },
    });
  }

  /** Enseignants en poste sur la matière de la classe, ou responsables de l'UE (réclamations, D-108). */
  async courseTeacherIds(
    classId: string,
    subjectId: string | null,
    teachingUnitId: string | null,
    client: Client = this.prisma.db,
  ): Promise<string[]> {
    if (teachingUnitId) {
      const rows = await client.unitResponsible.findMany({
        where: { classId, teachingUnitId },
        select: { teacherId: true },
      });
      return [...new Set(rows.map((r) => r.teacherId))];
    }
    if (!subjectId) return [];
    const rows = await client.teachingAssignment.findMany({
      where: { classId, subjectId, endedAt: null },
      select: { teacherId: true },
    });
    return [...new Set(rows.map((r) => r.teacherId))];
  }

  student(id: string, client: Client = this.prisma.db) {
    return client.student.findFirst({
      where: { id },
      select: { firstName: true, lastName: true, matricule: true },
    });
  }

  // ─── Variables des messages ───

  className(id: string | null | undefined, client: Client = this.prisma.db) {
    return id ? client.academicClass.findFirst({ where: { id }, select: { name: true } }) : null;
  }

  assessment(id: string, client: Client = this.prisma.db) {
    return client.assessment.findFirst({
      where: { id },
      select: {
        title: true,
        classId: true,
        subjectId: true,
        teachingUnitId: true,
      },
    });
  }

  subjectName(id: string | null | undefined, client: Client = this.prisma.db) {
    return id ? client.subject.findFirst({ where: { id }, select: { name: true } }) : null;
  }

  unitName(id: string | null | undefined, client: Client = this.prisma.db) {
    return id ? client.teachingUnit.findFirst({ where: { id }, select: { name: true } }) : null;
  }

  deliberation(id: string, client: Client = this.prisma.db) {
    return client.deliberation.findFirst({ where: { id }, select: { title: true, classId: true } });
  }

  attendanceSession(id: string, client: Client = this.prisma.db) {
    return client.attendanceSession.findFirst({
      where: { id },
      select: { startsAt: true, subjectId: true },
    });
  }

  placement(
    ids: { programId: string; levelId: string; academicYearId: string },
    client: Client = this.prisma.db,
  ) {
    return Promise.all([
      client.program.findFirst({ where: { id: ids.programId }, select: { name: true } }),
      client.level.findFirst({ where: { id: ids.levelId }, select: { name: true } }),
      client.academicYear.findFirst({ where: { id: ids.academicYearId }, select: { name: true } }),
    ]);
  }

  // ─── Annonces ───

  createAnnouncement(tx: Client, data: Prisma.AnnouncementUncheckedCreateInput) {
    return tx.announcement.create({ data });
  }

  addAnnouncementRecipients(
    tx: Client,
    announcementId: string,
    institutionId: string,
    userIds: string[],
  ) {
    return tx.announcementRecipient.createMany({
      data: userIds.map((userId) => ({ institutionId, announcementId, userId })),
      skipDuplicates: true,
    });
  }

  setRecipientCount(tx: Client, id: string, recipientCount: number) {
    return tx.announcement.update({ where: { id }, data: { recipientCount } });
  }

  announcements(where: Prisma.AnnouncementWhereInput, skip: number, take: number) {
    return Promise.all([
      this.prisma.db.announcement.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.db.announcement.count({ where }),
    ]);
  }

  announcement(id: string) {
    return this.prisma.db.announcement.findFirst({ where: { id } });
  }

  recipientRows(userId: string, announcementIds: string[]) {
    if (announcementIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.announcementRecipient.findMany({
      where: { userId, announcementId: { in: announcementIds } },
    });
  }

  markAnnouncementRead(userId: string, announcementId: string) {
    return this.prisma.db.announcementRecipient.updateMany({
      where: { userId, announcementId, readAt: null },
      data: { readAt: new Date() },
    });
  }

  unreadAnnouncements(userId: string) {
    return this.prisma.db.announcementRecipient.count({
      where: { userId, readAt: null, announcement: { deletedAt: null } },
    });
  }

  async withdrawAnnouncement(id: string, data: { deletedById: string; deleteReason: string }) {
    const r = await this.prisma.db.announcement.updateMany({
      where: { id, deletedAt: null },
      data: { ...data, deletedAt: new Date() },
    });
    return r.count;
  }

  scopeName(scope: string, id: string | null) {
    if (!id) return Promise.resolve(null);
    const db = this.prisma.db;
    switch (scope) {
      case 'campus':
        return db.campus.findFirst({ where: { id }, select: { name: true } });
      case 'program':
        return db.program.findFirst({ where: { id }, select: { name: true } });
      case 'class':
        return db.academicClass.findFirst({ where: { id }, select: { name: true } });
      default:
        return Promise.resolve(null);
    }
  }

  /** Portées proposées à l'auteur d'une annonce ; `classIds` : seulement ces classes (enseignant). */
  async targets(classIds: string[] | null) {
    const live = { deletedAt: null, archivedAt: null };
    const [campuses, programs, classes] = await Promise.all([
      classIds
        ? []
        : this.prisma.db.campus.findMany({
            where: live,
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
          }),
      classIds
        ? []
        : this.prisma.db.program.findMany({
            where: live,
            select: { id: true, name: true },
            orderBy: { name: 'asc' },
          }),
      this.prisma.db.academicClass.findMany({
        where: {
          ...live,
          ...(classIds ? { id: { in: classIds } } : { academicYear: { isCurrent: true } }),
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { campuses, programs, classes };
  }

  /** Étudiants à inscription active dans la portée (tout l'établissement, un campus, une formation, une classe). */
  async scopeStudentIds(scope: string, scopeId: string | null): Promise<string[]> {
    const where: Prisma.StudentEnrollmentWhereInput = {
      status: 'active',
      student: { deletedAt: null },
    };
    if (scope === 'campus')
      where.OR = [{ campusId: scopeId }, { academicClass: { campusId: scopeId } }];
    if (scope === 'program') where.programId = scopeId!;
    if (scope === 'class') where.classId = scopeId!;
    const rows = await this.prisma.db.studentEnrollment.findMany({
      where,
      select: { studentId: true },
    });
    return [...new Set(rows.map((r) => r.studentId))];
  }

  /** Enseignants ayant une affectation en cours dans la portée. */
  async scopeTeacherIds(scope: string, scopeId: string | null): Promise<string[]> {
    const where: Prisma.TeachingAssignmentWhereInput = { endedAt: null };
    if (scope === 'campus') where.academicClass = { campusId: scopeId };
    if (scope === 'program') where.academicClass = { programId: scopeId! };
    if (scope === 'class') where.classId = scopeId!;
    const rows = await this.prisma.db.teachingAssignment.findMany({
      where,
      select: { teacherId: true },
    });
    return [...new Set(rows.map((r) => r.teacherId))];
  }

  /** Personnel : membres actifs ayant au moins un rôle autre qu'étudiant, tuteur ou enseignant. */
  async staffUserIds(institutionId: string): Promise<string[]> {
    const rows = await this.prisma.db.userRole.findMany({
      where: {
        role: {
          deletedAt: null,
          OR: [{ code: null }, { code: { notIn: ['student', 'guardian', 'teacher'] } }],
        },
        user: { status: 'active', memberships: { some: { institutionId, status: 'active' } } },
      },
      select: { userId: true },
    });
    return [...new Set(rows.map((r) => r.userId))];
  }

  // ─── Messagerie ───

  /** Profils de l'utilisateur : enseignant, étudiant, tuteur (pour les contacts autorisés). */
  async profiles(userId: string) {
    const [teacher, student, guardian] = await Promise.all([
      this.prisma.db.teacher.findFirst({
        where: { userId, deletedAt: null, archivedAt: null },
        select: { id: true },
      }),
      this.prisma.db.student.findFirst({
        where: { userId, deletedAt: null },
        select: { id: true },
      }),
      this.prisma.db.guardian.findFirst({
        where: { userId, deletedAt: null },
        select: { id: true },
      }),
    ]);
    return {
      teacherId: teacher?.id ?? null,
      studentId: student?.id ?? null,
      guardianId: guardian?.id ?? null,
    };
  }

  /** Comptes des étudiants des classes d'un enseignant (affectations en cours). */
  async studentUsersOfTeacher(teacherId: string): Promise<string[]> {
    const classes = await this.prisma.db.teachingAssignment.findMany({
      where: { teacherId, endedAt: null },
      select: { classId: true },
    });
    if (classes.length === 0) return [];
    const rows = await this.prisma.db.studentEnrollment.findMany({
      where: {
        classId: { in: classes.map((c) => c.classId) },
        status: 'active',
        student: { deletedAt: null, userId: { not: null } },
      },
      select: { student: { select: { userId: true } } },
    });
    return [...new Set(rows.map((r) => r.student.userId!))];
  }

  /** Comptes des enseignants des classes d'un étudiant. */
  async teacherUsersOfStudent(studentId: string): Promise<string[]> {
    const enrollments = await this.prisma.db.studentEnrollment.findMany({
      where: { studentId, status: 'active', classId: { not: null } },
      select: { classId: true },
    });
    if (enrollments.length === 0) return [];
    const rows = await this.prisma.db.teachingAssignment.findMany({
      where: {
        classId: { in: enrollments.map((e) => e.classId!) },
        endedAt: null,
        teacher: { deletedAt: null, archivedAt: null, userId: { not: null } },
      },
      select: { teacher: { select: { userId: true } } },
    });
    return [...new Set(rows.map((r) => r.teacher.userId!))];
  }

  /**
   * Recherche parmi les membres actifs (nom, prénom, e-mail). Part des adhésions (table de l'établissement, sous RLS)
   * et non des comptes : un filtre imbriqué depuis `users` ne verrait aucune adhésion.
   */
  async searchMembers(institutionId: string, q: string, onlyIds: string[] | null, take = 20) {
    const words = q.split(/\s+/).filter(Boolean);
    const rows = await this.prisma.db.userInstitution.findMany({
      where: {
        institutionId,
        status: 'active',
        ...(onlyIds ? { userId: { in: onlyIds } } : {}),
        user: {
          status: 'active',
          AND: words.map((w) => ({
            OR: [
              { firstName: { contains: w, mode: 'insensitive' as const } },
              { lastName: { contains: w, mode: 'insensitive' as const } },
              { email: { contains: w, mode: 'insensitive' as const } },
            ],
          })),
        },
      },
      orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
      take,
      select: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            userRoles: {
              where: { institutionId, role: { deletedAt: null } },
              select: { role: { select: { name: true } } },
            },
          },
        },
      },
    });
    return rows.map((r) => r.user);
  }

  createConversation(
    tx: Client,
    data: { institutionId: string; subject: string; createdById: string; participantIds: string[] },
  ) {
    return tx.conversation.create({
      data: {
        institutionId: data.institutionId,
        subject: data.subject,
        createdById: data.createdById,
        participants: {
          create: data.participantIds.map((userId) => ({
            institutionId: data.institutionId,
            userId,
            ...(userId === data.createdById ? { lastReadAt: new Date() } : {}),
          })),
        },
      },
    });
  }

  addMessage(
    tx: Client,
    data: { institutionId: string; conversationId: string; senderId: string; body: string },
  ) {
    return tx.message.create({ data });
  }

  touchConversation(tx: Client, id: string, at: Date) {
    return tx.conversation.update({ where: { id }, data: { lastMessageAt: at } });
  }

  markConversationRead(tx: Client, conversationId: string, userId: string) {
    return tx.conversationParticipant.updateMany({
      where: { conversationId, userId },
      data: { lastReadAt: new Date() },
    });
  }

  participation(conversationId: string, userId: string) {
    return this.prisma.db.conversationParticipant.findFirst({ where: { conversationId, userId } });
  }

  conversations(userId: string, skip: number, take: number) {
    const where: Prisma.ConversationWhereInput = { participants: { some: { userId } } };
    return Promise.all([
      this.prisma.db.conversation.findMany({
        where,
        orderBy: { lastMessageAt: 'desc' },
        skip,
        take,
        include: conversationInclude,
      }),
      this.prisma.db.conversation.count({ where }),
    ]);
  }

  conversation(id: string) {
    return this.prisma.db.conversation.findFirst({
      where: { id },
      include: {
        participants: { select: { userId: true, lastReadAt: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  /** Messages non lus (d'autres participants, après la dernière lecture) par conversation. */
  async unreadCounts(userId: string, conversationIds: string[]): Promise<Map<string, number>> {
    if (conversationIds.length === 0) return new Map();
    const rows = await this.prisma.tx(
      (tx) => tx.$queryRaw<{ conversation_id: string; n: bigint }[]>`
      SELECT m.conversation_id, count(*)::bigint AS n
        FROM messages m
        JOIN conversation_participants p
          ON p.conversation_id = m.conversation_id AND p.user_id = ${userId}::uuid
       WHERE m.conversation_id = ANY(${conversationIds}::uuid[])
         AND m.sender_id <> ${userId}::uuid
         AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)
       GROUP BY m.conversation_id`,
    );
    return new Map(rows.map((r) => [r.conversation_id, Number(r.n)]));
  }

  async unreadMessages(userId: string): Promise<number> {
    const rows = await this.prisma.tx(
      (tx) => tx.$queryRaw<{ n: bigint }[]>`
      SELECT count(*)::bigint AS n
        FROM messages m
        JOIN conversation_participants p
          ON p.conversation_id = m.conversation_id AND p.user_id = ${userId}::uuid
       WHERE m.sender_id <> ${userId}::uuid
         AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)`,
    );
    return Number(rows[0]?.n ?? 0);
  }
}

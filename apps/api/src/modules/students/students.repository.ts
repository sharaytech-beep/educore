import { Injectable } from '@nestjs/common';
import type { Prisma, StudentStatus, TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

type Client = TenantTransactionClient | PrismaService['db'];

export const enrollmentInclude = {
  academicYear: { select: { name: true, startDate: true } },
  program: { select: { name: true } },
  level: { select: { name: true } },
  academicClass: { select: { name: true } },
  campus: { select: { name: true } },
} satisfies Prisma.StudentEnrollmentInclude;

export type EnrollmentRow = Prisma.StudentEnrollmentGetPayload<{
  include: typeof enrollmentInclude;
}>;

export const studentDetailInclude = {
  enrollments: {
    include: enrollmentInclude,
    orderBy: [{ enrolledOn: 'desc' }, { createdAt: 'desc' }],
  },
  guardians: {
    include: {
      guardian: {
        include: {
          students: {
            select: {
              student: { select: { id: true, firstName: true, lastName: true, deletedAt: true } },
            },
          },
        },
      },
    },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
  },
  documents: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
  statusHistory: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.StudentInclude;

export type StudentDetailRow = Prisma.StudentGetPayload<{ include: typeof studentDetailInclude }>;

/** Accès Prisma du module 07 (CLAUDE.md §4) : dossiers, tuteurs, inscriptions, statuts, pièces. */
/** Sujet protégé par une autorisation du lien tuteur. */
export type GuardianTopic = 'results' | 'attendance' | 'finance';
const GUARDIAN_FLAGS = {
  results: 'canViewResults',
  attendance: 'canViewAttendance',
  finance: 'canViewFinance',
} as const;

@Injectable()
export class StudentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  // ─── Dossiers ────────────────────────────────────────────────────────────────

  listStudents(
    where: Prisma.StudentWhereInput,
    orderBy: Prisma.StudentOrderByWithRelationInput[],
    page: { skip: number; take: number },
    enrollmentWhere: Prisma.StudentEnrollmentWhereInput,
  ) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.student.findMany({
        where: filter,
        orderBy,
        ...page,
        include: {
          enrollments: {
            where: enrollmentWhere,
            include: enrollmentInclude,
            orderBy: [{ isSecondary: 'asc' }, { enrolledOn: 'desc' }],
            take: 1,
          },
        },
      }),
      this.prisma.db.student.count({ where: filter }),
    ]);
  }

  findStudent(id: string, client?: Client) {
    return (client ?? this.prisma.db).student.findFirst({
      where: { id, deletedAt: null },
      include: studentDetailInclude,
    });
  }

  /** Dossier visible dans la portée de l'utilisateur (`scope` : filtre de StudentsScope, null = tout). */
  async idsWhere(scope: Prisma.StudentWhereInput): Promise<string[]> {
    const rows = await this.prisma.db.student.findMany({
      where: { AND: [{ deletedAt: null }, scope] },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** Classes des inscriptions actives des étudiants donnés (emplois du temps, présences). */
  activeClassIds(where: Prisma.StudentWhereInput) {
    return this.prisma.db.studentEnrollment
      .findMany({
        where: {
          status: 'active',
          classId: { not: null },
          student: { AND: [{ deletedAt: null }, where] },
        },
        select: { classId: true },
        distinct: ['classId'],
      })
      .then((rows) => rows.map((r) => r.classId).filter((id): id is string => id !== null));
  }

  activeProgramIds(where: Prisma.StudentWhereInput) {
    return this.prisma.db.studentEnrollment
      .findMany({
        where: { status: 'active', student: { AND: [{ deletedAt: null }, where] } },
        select: { programId: true },
        distinct: ['programId'],
      })
      .then((rows) => rows.map((r) => r.programId));
  }

  /** Liste d'appel : étudiants actifs à inscription active dans la classe, par nom. */
  classRoster(classId: string) {
    return this.prisma.db.studentEnrollment.findMany({
      where: { classId, status: 'active', student: { deletedAt: null, status: 'active' } },
      select: {
        programId: true,
        student: {
          select: { id: true, matricule: true, firstName: true, lastName: true, photoFileId: true },
        },
      },
      orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    });
  }

  /** Inscription active principale la plus récente d'un étudiant (toutes années). */
  currentEnrollment(studentId: string) {
    return this.prisma.db.studentEnrollment.findFirst({
      where: { studentId, status: 'active', isSecondary: false },
      select: { programId: true, academicYearId: true, classId: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Effectif d'une classe : étudiants actifs inscrits (inscription active) dans la classe. */
  classHeadcount(classId: string) {
    return this.prisma.db.studentEnrollment.count({
      where: { classId, status: 'active', student: { deletedAt: null, status: 'active' } },
    });
  }

  findScoped(id: string, scope: Prisma.StudentWhereInput | null) {
    return this.prisma.db.student.findFirst({
      where: { AND: [{ id, deletedAt: null }, scope ?? {}] },
      select: {
        id: true,
        status: true,
        photoFileId: true,
        firstName: true,
        lastName: true,
        matricule: true,
      },
    });
  }

  findStudentBasic(id: string, client?: Client) {
    return (client ?? this.prisma.db).student.findFirst({ where: { id, deletedAt: null } });
  }

  findByApplication(applicationId: string, client: Client) {
    return client.student.findFirst({ where: { applicationId } });
  }

  findByUser(userId: string, client?: Client) {
    return (client ?? this.prisma.db).student.findFirst({ where: { userId, deletedAt: null } });
  }

  /** Dossiers ressemblants : même nom et prénom (et date de naissance si connue), ou même téléphone, ou même e-mail. */
  possibleDuplicates(
    input: {
      firstName: string;
      lastName: string;
      birthDate?: Date | null;
      phone?: string | null;
      email?: string | null;
    },
    client?: Client,
  ) {
    const or: Prisma.StudentWhereInput[] = [
      {
        firstName: { equals: input.firstName, mode: 'insensitive' },
        lastName: { equals: input.lastName, mode: 'insensitive' },
        ...(input.birthDate ? { birthDate: input.birthDate } : {}),
      },
    ];
    if (input.phone) or.push({ phone: input.phone });
    if (input.email) or.push({ email: { equals: input.email, mode: 'insensitive' } });
    return (client ?? this.prisma.db).student.findMany({
      where: { deletedAt: null, OR: or },
      take: 10,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Code de la formation (matricule au format {PROG}), lu dans la transaction de création. */
  programCode(client: Client, id: string) {
    return client.program.findFirst({ where: { id }, select: { id: true, code: true } });
  }

  createStudent(client: Client, data: Prisma.StudentUncheckedCreateInput) {
    return client.student.create({ data });
  }

  updateStudent(id: string, data: Prisma.StudentUncheckedUpdateInput, client?: Client) {
    return (client ?? this.prisma.db).student.update({ where: { id }, data });
  }

  /** Change le statut si le dossier est toujours dans l'état attendu, et écrit l'historique. */
  async changeStatus(
    client: TenantTransactionClient,
    input: {
      institutionId: string;
      studentId: string;
      from: StudentStatus;
      to: StudentStatus;
      reason: string | null;
      actorUserId: string | null;
    },
  ): Promise<boolean> {
    const updated = await client.student.updateMany({
      where: { id: input.studentId, status: input.from, deletedAt: null },
      data: { status: input.to, updatedById: input.actorUserId },
    });
    if (updated.count !== 1) return false;
    await this.addHistory(client, input);
    return true;
  }

  addHistory(
    client: Client,
    input: {
      institutionId: string;
      studentId: string;
      from: StudentStatus | null;
      to: StudentStatus;
      reason: string | null;
      actorUserId: string | null;
    },
  ) {
    return client.studentStatusHistory.create({
      data: {
        institutionId: input.institutionId,
        studentId: input.studentId,
        fromStatus: input.from,
        toStatus: input.to,
        reason: input.reason,
        actorUserId: input.actorUserId,
      },
    });
  }

  // ─── Inscriptions ────────────────────────────────────────────────────────────

  /** Clôt les inscriptions en cours (fin de parcours : diplôme, abandon, exclusion, transfert). */
  closeActiveEnrollments(client: Client, studentId: string, actorUserId: string | null) {
    return client.studentEnrollment.updateMany({
      where: { studentId, status: 'active' },
      data: { status: 'completed', updatedById: actorUserId },
    });
  }

  findEnrollment(id: string, client?: Client) {
    return (client ?? this.prisma.db).studentEnrollment.findFirst({
      where: { id },
      include: enrollmentInclude,
    });
  }

  activeEnrollment(studentId: string, academicYearId: string, client: Client) {
    return client.studentEnrollment.findFirst({
      where: { studentId, academicYearId, status: 'active', isSecondary: false },
    });
  }

  latestEnrollment(studentId: string, client?: Client) {
    return (client ?? this.prisma.db).studentEnrollment.findFirst({
      where: { studentId, status: { not: 'cancelled' } },
      orderBy: [{ enrolledOn: 'desc' }, { createdAt: 'desc' }],
    });
  }

  /** Dossiers retrouvés par matricule (import d'une promotion). */
  findByMatricules(client: Client, matricules: string[]) {
    return client.student.findMany({
      where: { matricule: { in: matricules }, deletedAt: null },
      select: { id: true, matricule: true, status: true },
    });
  }

  /** Inscriptions (non annulées) de ces étudiants dans une classe. */
  classEnrollmentsOf(client: Client, classId: string, studentIds: string[]) {
    return client.studentEnrollment.findMany({
      where: { classId, studentId: { in: studentIds }, status: { not: 'cancelled' } },
      select: { id: true, studentId: true, status: true },
    });
  }

  /** Clôt les inscriptions actives d'une classe créées par l'import d'une promotion. */
  completeImportedEnrollments(
    client: Client,
    classId: string,
    marker: string,
    actorUserId: string | null,
  ) {
    return client.studentEnrollment.updateMany({
      where: { classId, status: 'active', notes: marker },
      data: { status: 'completed', updatedById: actorUserId },
    });
  }

  createEnrollment(client: Client, data: Prisma.StudentEnrollmentUncheckedCreateInput) {
    return client.studentEnrollment.create({ data });
  }

  updateEnrollment(
    id: string,
    data: Prisma.StudentEnrollmentUncheckedUpdateInput,
    client?: Client,
  ) {
    return (client ?? this.prisma.db).studentEnrollment.update({ where: { id }, data });
  }

  /** Inscriptions actives d'une classe (effectif). */
  countClassEnrollments(classId: string, client?: Client) {
    return (client ?? this.prisma.db).studentEnrollment.count({
      where: { classId, status: 'active', student: { deletedAt: null } },
    });
  }

  /** Inscriptions actives d'une année regroupées par formation et classe. */
  enrollmentCounts(academicYearId: string, scope: Prisma.StudentWhereInput | null) {
    return this.prisma.db.studentEnrollment.groupBy({
      by: ['programId', 'classId'],
      where: {
        academicYearId,
        status: 'active',
        student: { AND: [{ deletedAt: null }, ...(scope ? [scope] : [])] },
      },
      _count: { _all: true },
    });
  }

  // ─── Tuteurs ─────────────────────────────────────────────────────────────────

  searchGuardians(q: string) {
    return this.prisma.db.guardian.findMany({
      where: {
        deletedAt: null,
        OR: [
          { lastName: { contains: q, mode: 'insensitive' } },
          { firstName: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q } },
          { email: { contains: q, mode: 'insensitive' } },
        ],
      },
      take: 10,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }

  findGuardian(id: string) {
    return this.prisma.db.guardian.findFirst({ where: { id, deletedAt: null } });
  }

  createGuardian(client: Client, data: Prisma.GuardianUncheckedCreateInput) {
    return client.guardian.create({ data });
  }

  updateGuardian(id: string, data: Prisma.GuardianUncheckedUpdateInput, client?: Client) {
    return (client ?? this.prisma.db).guardian.update({ where: { id }, data });
  }

  findLink(id: string) {
    return this.prisma.db.studentGuardian.findFirst({ where: { id } });
  }

  createLink(client: Client, data: Prisma.StudentGuardianUncheckedCreateInput) {
    return client.studentGuardian.create({ data });
  }

  updateLink(id: string, data: Prisma.StudentGuardianUncheckedUpdateInput, client?: Client) {
    return (client ?? this.prisma.db).studentGuardian.update({ where: { id }, data });
  }

  countLinks(client: Client, studentId: string) {
    return client.studentGuardian.count({ where: { studentId } });
  }

  /** Un seul tuteur principal par étudiant. */
  clearPrimary(client: Client, studentId: string, exceptLinkId?: string) {
    return client.studentGuardian.updateMany({
      where: { studentId, isPrimary: true, ...(exceptLinkId ? { id: { not: exceptLinkId } } : {}) },
      data: { isPrimary: false },
    });
  }

  deleteLink(id: string) {
    return this.prisma.db.studentGuardian.delete({ where: { id } });
  }

  // ─── Pièces ──────────────────────────────────────────────────────────────────

  createDocument(client: Client, data: Prisma.StudentDocumentUncheckedCreateInput) {
    return client.studentDocument.create({ data });
  }

  findDocument(studentId: string, id: string) {
    return this.prisma.db.studentDocument.findFirst({ where: { id, studentId, deletedAt: null } });
  }

  updateDocument(id: string, data: Prisma.StudentDocumentUncheckedUpdateInput) {
    return this.prisma.db.studentDocument.update({ where: { id }, data });
  }

  fileInfos(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.db.storedFile.findMany({
      where: { id: { in: ids } },
      select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
    });
  }

  /** Dossiers de la liste filtrée, avec leur compte et leur invitation ouverte (envoi groupé). */
  accountCandidates(where: Prisma.StudentWhereInput, take: number) {
    const now = new Date();
    return this.prisma.db.student.findMany({
      where: { ...where, deletedAt: null },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take,
      select: {
        id: true,
        matricule: true,
        firstName: true,
        lastName: true,
        email: true,
        userId: true,
        status: true,
        accountInvitations: {
          where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
          select: { id: true },
          take: 1,
        },
      },
    });
  }

  /** Dossiers visibles parmi `ids` (portée de l'utilisateur). */
  scopedForAccounts(ids: string[], scope: Prisma.StudentWhereInput | null) {
    return this.prisma.db.student.findMany({
      where: { AND: [{ id: { in: ids }, deletedAt: null }, scope ?? {}] },
      select: { id: true, email: true, userId: true, status: true },
    });
  }

  namesByIds(ids: string[]) {
    return this.prisma.db.student.findMany({
      where: { id: { in: ids } },
      select: { id: true, matricule: true, firstName: true, lastName: true },
    });
  }

  userEmail(id: string) {
    return this.prisma.db.user.findUnique({ where: { id }, select: { email: true } });
  }

  userNames(ids: (string | null)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve([]);
    return this.prisma.db.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, firstName: true, lastName: true },
    });
  }

  // ─── Portée de lecture et indicateurs ────────────────────────────────────────

  /** Attributions de l'utilisateur qui accordent `permission` : portée et nature du droit. */
  grants(userId: string, permission: string) {
    return this.prisma.db.userRole.findMany({
      where: {
        userId,
        role: { deletedAt: null, permissions: { some: { permission: { code: permission } } } },
      },
      select: {
        scopeType: true,
        scopeId: true,
        role: {
          select: {
            code: true,
            permissions: {
              where: { permission: { code: permission } },
              select: { grant: true },
            },
          },
        },
      },
    });
  }

  /**
   * Étudiants dont le compte est tuteur ; avec `topic`, seulement les liens qui autorisent ce sujet (résultats,
   * présences, finances : droits définis par lien, module 07).
   */
  // ─── Portails (module 17) ─────────────────────────────────────────────────────

  /** Dossiers du portail : identité, coordonnées, inscription active principale, liens tuteurs. */
  portalStudents(where: Prisma.StudentWhereInput) {
    return this.prisma.db.student.findMany({
      where: { ...where, deletedAt: null },
      include: {
        enrollments: {
          where: { status: 'active', isSecondary: false },
          include: enrollmentInclude,
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        guardians: {
          include: { guardian: { select: { firstName: true, lastName: true } } },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
  }

  /** Liens tuteur du compte `userId` (un par enfant). */
  guardianLinksOfUser(userId: string) {
    return this.prisma.db.studentGuardian.findMany({
      where: { guardian: { userId, deletedAt: null }, student: { deletedAt: null } },
      select: {
        id: true,
        studentId: true,
        relationship: true,
        canViewResults: true,
        canViewAttendance: true,
        canViewFinance: true,
      },
    });
  }

  guardianStudentIds(userId: string, topic?: GuardianTopic) {
    return this.prisma.db.studentGuardian
      .findMany({
        where: {
          guardian: { userId, deletedAt: null },
          ...(topic ? { [GUARDIAN_FLAGS[topic]]: true } : {}),
        },
        select: { studentId: true },
      })
      .then((rows) => rows.map((r) => r.studentId));
  }
}

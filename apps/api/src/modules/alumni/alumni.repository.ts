import { Injectable } from '@nestjs/common';
import { Prisma, type TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

/**
 * Anciens étudiants (module 23c) : accès Prisma seulement ici. Filtre de l'établissement automatique (RLS).
 * Étudiants et formations appartiennent aux modules 07 et 04 : ils ne sont ici que lus (libellés, candidats).
 */
@Injectable()
export class AlumniRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 60_000 });
  }

  // ─── Lectures d'autres modules ───

  programs() {
    return this.prisma.db.program.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true },
    });
  }

  findProgram(id: string) {
    return this.prisma.db.program.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true },
    });
  }

  students(ids: string[]) {
    return this.prisma.db.student.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: {
        id: true,
        matricule: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        userId: true,
        status: true,
      },
    });
  }

  /** Étudiants passés « diplômé » à la main : formation de leur dernière inscription, année du passage. */
  manualGraduates(institutionId: string) {
    return this.prisma.tx((tx) =>
      tx.$queryRaw<
        Array<{
          student_id: string;
          program_id: string;
          program_name: string;
          year: number;
        }>
      >(Prisma.sql`
        SELECT s.id AS student_id, e.program_id, p.name AS program_name,
               extract(year FROM COALESCE(h.created_at, s.updated_at))::int AS year
          FROM students s
          JOIN LATERAL (
                SELECT program_id FROM student_enrollments
                 WHERE student_id = s.id AND NOT is_secondary
                 ORDER BY enrolled_on DESC LIMIT 1
               ) e ON true
          JOIN programs p ON p.id = e.program_id
          LEFT JOIN LATERAL (
                SELECT created_at FROM student_status_history
                 WHERE student_id = s.id AND to_status = 'graduated'
                 ORDER BY created_at DESC LIMIT 1
               ) h ON true
         WHERE s.institution_id = ${institutionId}::uuid
           AND s.deleted_at IS NULL
           AND s.status = 'graduated'`),
    );
  }

  // ─── Diplômés ───

  /** Couples étudiant + formation déjà enregistrés. */
  async recordedPairs(): Promise<Set<string>> {
    const rows = await this.prisma.db.alumniRecord.findMany({
      where: { deletedAt: null, studentId: { not: null } },
      select: { studentId: true, programId: true },
    });
    return new Set(rows.map((r) => `${r.studentId}|${r.programId}`));
  }

  hasRecord(tx: TenantTransactionClient, studentId: string, programId: string) {
    return tx.alumniRecord.findFirst({
      where: { studentId, programId, deletedAt: null },
      select: { id: true },
    });
  }

  createRecord(tx: TenantTransactionClient, data: Prisma.AlumniRecordUncheckedCreateInput) {
    return tx.alumniRecord.create({ data });
  }

  createRecords(tx: TenantTransactionClient, data: Prisma.AlumniRecordCreateManyInput[]) {
    return tx.alumniRecord.createMany({ data });
  }

  listRecords(where: Prisma.AlumniRecordWhereInput, skip: number, take: number) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.alumniRecord.findMany({
        where: filter,
        orderBy: [{ graduationYear: 'desc' }, { lastName: 'asc' }, { firstName: 'asc' }],
        skip,
        take,
      }),
      this.prisma.db.alumniRecord.count({ where: filter }),
    ]);
  }

  findRecord(id: string) {
    return this.prisma.db.alumniRecord.findFirst({ where: { id, deletedAt: null } });
  }

  updateRecord(id: string, data: Prisma.AlumniRecordUncheckedUpdateInput) {
    return this.prisma.db.alumniRecord.update({ where: { id }, data });
  }

  /** Doublons d'import : nom, prénom, formation et année déjà présents. */
  importKeys() {
    return this.prisma.db.alumniRecord.findMany({
      where: { deletedAt: null },
      select: { firstName: true, lastName: true, programName: true, graduationYear: true },
    });
  }

  recordsOfUser(userId: string) {
    return this.prisma.db.alumniRecord.findMany({
      where: { userId, deletedAt: null },
      orderBy: { graduationYear: 'desc' },
      select: { id: true, programId: true, programName: true, graduationYear: true, mention: true },
    });
  }

  /** Tous les diplômés, pour les statistiques (situation lue sur le profil consenti). */
  statsRows() {
    return this.prisma.db.alumniRecord.findMany({
      where: { deletedAt: null },
      select: { programId: true, programName: true, graduationYear: true, userId: true },
    });
  }

  countRecords() {
    return this.prisma.db.alumniRecord.count({ where: { deletedAt: null } });
  }

  recordYears() {
    return this.prisma.db.alumniRecord.findMany({
      where: { deletedAt: null },
      distinct: ['graduationYear'],
      orderBy: { graduationYear: 'desc' },
      select: { graduationYear: true },
    });
  }

  // ─── Profils ───

  profile(userId: string) {
    return this.prisma.db.alumniProfile.findFirst({ where: { userId } });
  }

  consentedProfiles(userIds: string[]) {
    return this.prisma.db.alumniProfile.findMany({
      where: { userId: { in: userIds }, consentedAt: { not: null } },
      select: { userId: true, situation: true },
    });
  }

  upsertProfile(
    tx: TenantTransactionClient,
    institutionId: string,
    userId: string,
    data: Omit<Prisma.AlumniProfileUncheckedCreateInput, 'institutionId' | 'userId'>,
  ) {
    return tx.alumniProfile.upsert({
      where: { institutionId_userId: { institutionId, userId } },
      create: { ...data, institutionId, userId },
      update: data,
    });
  }

  countProfiles() {
    return Promise.all([
      this.prisma.db.alumniProfile.count({ where: { consentedAt: { not: null } } }),
      this.prisma.db.alumniProfile.count({
        where: { consentedAt: { not: null }, directoryOptIn: true },
      }),
    ]);
  }

  directory(where: Prisma.AlumniProfileWhereInput, skip: number, take: number) {
    const filter: Prisma.AlumniProfileWhereInput = {
      ...where,
      consentedAt: { not: null },
      directoryOptIn: true,
    };
    return Promise.all([
      this.prisma.db.alumniProfile.findMany({
        where: filter,
        orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
        skip,
        take,
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              alumniRecords: {
                where: { deletedAt: null },
                orderBy: { graduationYear: 'desc' },
                select: { programName: true, graduationYear: true },
              },
            },
          },
        },
      }),
      this.prisma.db.alumniProfile.count({ where: filter }),
    ]);
  }

  /** Comptes à prévenir d'une offre : consentement et choix « recevoir les offres », formation visée. */
  offerRecipients(tx: TenantTransactionClient, programId: string | null) {
    return tx.alumniProfile.findMany({
      where: {
        consentedAt: { not: null },
        offersOptIn: true,
        user: {
          alumniRecords: {
            some: { deletedAt: null, ...(programId ? { programId } : {}) },
          },
        },
      },
      select: { userId: true },
    });
  }

  // ─── Offres ───

  listOffers(where: Prisma.AlumniJobOfferWhereInput, skip: number, take: number) {
    const filter = { ...where, deletedAt: null };
    return Promise.all([
      this.prisma.db.alumniJobOffer.findMany({
        where: filter,
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
        skip,
        take,
        include: { program: { select: { name: true } } },
      }),
      this.prisma.db.alumniJobOffer.count({ where: filter }),
    ]);
  }

  findOffer(id: string) {
    return this.prisma.db.alumniJobOffer.findFirst({
      where: { id, deletedAt: null },
      include: { program: { select: { name: true } } },
    });
  }

  createOffer(data: Prisma.AlumniJobOfferUncheckedCreateInput) {
    return this.prisma.db.alumniJobOffer.create({
      data,
      include: { program: { select: { name: true } } },
    });
  }

  updateOffer(
    client: TenantTransactionClient | null,
    id: string,
    data: Prisma.AlumniJobOfferUncheckedUpdateInput,
  ) {
    return (client ?? this.prisma.db).alumniJobOffer.update({
      where: { id },
      data,
      include: { program: { select: { name: true } } },
    });
  }

  countPublishedOffers() {
    return this.prisma.db.alumniJobOffer.count({ where: { status: 'published', deletedAt: null } });
  }
}

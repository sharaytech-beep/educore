import { Injectable } from '@nestjs/common';
import { Prisma, type TenantTransactionClient } from '@educore/database';
import { PrismaService } from '../../core/database/prisma.service';

export const deliberationInclude = {
  jury: { orderBy: [{ sortOrder: 'asc' as const }] },
  _count: { select: { results: true } },
} satisfies Prisma.DeliberationInclude;
export type DeliberationRow = Prisma.DeliberationGetPayload<{
  include: typeof deliberationInclude;
}>;

export const resultInclude = {
  student: {
    select: { id: true, firstName: true, lastName: true, matricule: true },
  },
} satisfies Prisma.DeliberationResultInclude;
export type ResultRow = Prisma.DeliberationResultGetPayload<{ include: typeof resultInclude }>;

/** Accès Prisma du module 13. */
@Injectable()
export class DeliberationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  tx<T>(fn: (tx: TenantTransactionClient) => Promise<T>): Promise<T> {
    return this.prisma.tx(fn, { timeout: 120_000 });
  }

  userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return Promise.resolve(new Map<string, string>());
    return this.prisma.db.user
      .findMany({
        where: { id: { in: unique } },
        select: { id: true, firstName: true, lastName: true },
      })
      .then((rows) => new Map(rows.map((u) => [u.id, `${u.firstName} ${u.lastName}`])));
  }

  // ─── Intitulés recopiés (D-102) ───

  /** Délibérations calculées (structure figée dans `stats`), pour corriger leurs intitulés. */
  snapshots(tx: TenantTransactionClient) {
    return tx.deliberation.findMany({
      where: { stats: { not: Prisma.AnyNull } },
      select: { id: true, stats: true },
    });
  }

  updateSnapshot(tx: TenantTransactionClient, id: string, stats: Prisma.InputJsonValue) {
    return tx.deliberation.update({ where: { id }, data: { stats } });
  }

  /**
   * Renommage des UE (D-102, D-104) : recopie les nouveaux codes dans `details.unitCodes` de tous les résultats de
   * l'établissement, en une seule requête (des centaines de résultats : une mise à jour par ligne dépassait le délai
   * de la transaction). Le déclencheur laisse changer cette seule clé des résultats verrouillés, dans cette transaction.
   * Renvoie le nombre de résultats modifiés.
   */
  async relabelResultCodes(
    tx: TenantTransactionClient,
    codes: Record<string, string>,
  ): Promise<number> {
    await tx.$executeRaw`SELECT set_config('educore.deliberation_relabel', 'on', true)`;
    const map = JSON.stringify(codes);
    return tx.$executeRaw`
      UPDATE deliberation_results r
         SET details = jsonb_set(
               r.details,
               '{unitCodes}',
               (r.details -> 'unitCodes') || (
                 SELECT jsonb_object_agg(e.key, ${map}::jsonb -> e.key)
                   FROM jsonb_each_text(r.details -> 'unitCodes') e
                  WHERE jsonb_exists(${map}::jsonb, e.key)
               )
             )
       WHERE r.institution_id = educore_current_institution()
         AND jsonb_typeof(r.details -> 'unitCodes') = 'object'
         AND EXISTS (
               SELECT 1
                 FROM jsonb_each_text(r.details -> 'unitCodes') e
                WHERE jsonb_exists(${map}::jsonb, e.key)
                  AND ${map}::jsonb ->> e.key IS DISTINCT FROM e.value
             )`;
  }

  // ─── Réglages ───

  settings() {
    return this.prisma.db.deliberationSettings.findFirst();
  }

  saveSettings(
    tx: TenantTransactionClient,
    institutionId: string,
    data: Omit<Prisma.DeliberationSettingsUncheckedCreateInput, 'institutionId'>,
  ) {
    return tx.deliberationSettings.upsert({
      where: { institutionId },
      create: { institutionId, ...data },
      update: data,
    });
  }

  /** Format de l'export des promotions ; crée les réglages (valeurs courantes) s'ils n'existent pas. */
  savePromotionExport(
    tx: TenantTransactionClient,
    institutionId: string,
    format: unknown,
    defaults: Omit<Prisma.DeliberationSettingsUncheckedCreateInput, 'institutionId'>,
  ) {
    const promotionExport = format as Prisma.InputJsonValue;
    return tx.deliberationSettings.upsert({
      where: { institutionId },
      create: { institutionId, ...defaults, promotionExport },
      update: { promotionExport, updatedById: defaults.updatedById ?? null },
    });
  }

  // ─── Délibérations ───

  list(params: {
    where: Prisma.DeliberationWhereInput;
    orderBy: Prisma.DeliberationOrderByWithRelationInput[];
    skip: number;
    take: number;
  }) {
    const where = { ...params.where, deletedAt: null };
    return Promise.all([
      this.prisma.db.deliberation.count({ where }),
      this.prisma.db.deliberation.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
        include: deliberationInclude,
      }),
    ]).then(([total, rows]) => ({ total, rows }));
  }

  find(id: string, client: TenantTransactionClient | PrismaService['db'] = this.prisma.db) {
    return client.deliberation.findFirst({
      where: { id, deletedAt: null },
      include: deliberationInclude,
    });
  }

  findLive(where: {
    classId: string;
    kind: 'period' | 'year';
    periodIndex: number | null;
    session: 'normal' | 'retake';
  }) {
    return this.prisma.db.deliberation.findFirst({
      where: { ...where, deletedAt: null },
      select: { id: true },
    });
  }

  /** Délibérations validées ou publiées d'une classe (récapitulatif des périodes de l'année). */
  validatedOfClass(classId: string) {
    return this.prisma.db.deliberation.findMany({
      where: { classId, deletedAt: null, status: { in: ['validated', 'published'] } },
      orderBy: [{ periodIndex: 'asc' }, { session: 'asc' }],
    });
  }

  create(tx: TenantTransactionClient, data: Prisma.DeliberationUncheckedCreateInput) {
    return tx.deliberation.create({ data, select: { id: true } });
  }

  update(tx: TenantTransactionClient, id: string, data: Prisma.DeliberationUncheckedUpdateInput) {
    return tx.deliberation.update({ where: { id }, data });
  }

  /** Changement d'étape conditionnel (concurrence) : 0 ligne si l'étape a changé entre-temps. */
  move(
    tx: TenantTransactionClient,
    id: string,
    from: Prisma.DeliberationWhereInput['status'],
    data: Prisma.DeliberationUncheckedUpdateManyInput,
  ) {
    return tx.deliberation.updateMany({ where: { id, status: from, deletedAt: null }, data });
  }

  addTransition(
    tx: TenantTransactionClient,
    data: Prisma.DeliberationTransitionUncheckedCreateInput,
  ) {
    return tx.deliberationTransition.create({ data });
  }

  transitions(deliberationId: string) {
    return this.prisma.db.deliberationTransition.findMany({
      where: { deliberationId },
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  replaceJury(
    tx: TenantTransactionClient,
    deliberationId: string,
    institutionId: string,
    members: { name: string; role: string; teacherId: string | null }[],
  ) {
    return tx.deliberationJuryMember.deleteMany({ where: { deliberationId } }).then(() =>
      tx.deliberationJuryMember.createMany({
        data: members.map((m, i) => ({
          institutionId,
          deliberationId,
          name: m.name,
          role: m.role,
          teacherId: m.teacherId,
          sortOrder: i,
        })),
      }),
    );
  }

  // ─── Résultats ───

  results(
    deliberationId: string,
    client: TenantTransactionClient | PrismaService['db'] = this.prisma.db,
  ) {
    return client.deliberationResult.findMany({
      where: { deliberationId },
      include: resultInclude,
      orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    });
  }

  findResult(id: string) {
    return this.prisma.db.deliberationResult.findFirst({
      where: { id },
      include: { ...resultInclude, deliberation: { include: deliberationInclude } },
    });
  }

  /** Résultats d'un étudiant dans des délibérations validées ou publiées. */
  studentResults(studentId: string, statuses: ('validated' | 'published')[]) {
    return this.prisma.db.deliberationResult.findMany({
      where: { studentId, deliberation: { deletedAt: null, status: { in: statuses } } },
      include: { deliberation: true },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  /** Résultats de semestre validés de ces étudiants dans ces classes (moyenne de cursus). */
  cursusResults(studentIds: string[], classIds: string[]) {
    if (studentIds.length === 0 || classIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.deliberationResult.findMany({
      where: {
        studentId: { in: studentIds },
        deliberation: {
          deletedAt: null,
          kind: 'period',
          status: { in: ['validated', 'published'] },
          classId: { in: classIds },
        },
      },
      select: {
        studentId: true,
        average: true,
        finalAverage: true,
        deliberation: { select: { classId: true, periodIndex: true, session: true } },
      },
    });
  }

  /** Résultats validés antérieurs (capitalisation des UE acquises), d'une autre année. */
  previousResults(studentIds: string[], academicYearId: string) {
    if (studentIds.length === 0) return Promise.resolve([]);
    return this.prisma.db.deliberationResult.findMany({
      where: {
        studentId: { in: studentIds },
        lockedAt: { not: null },
        deliberation: { deletedAt: null, academicYearId: { not: academicYearId } },
      },
      select: { studentId: true, details: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }],
    });
  }

  deleteResults(tx: TenantTransactionClient, deliberationId: string, keep: string[]) {
    return tx.deliberationResult.deleteMany({
      where: { deliberationId, studentId: { notIn: keep } },
    });
  }

  upsertResult(
    tx: TenantTransactionClient,
    key: { deliberationId: string; studentId: string },
    data: Omit<Prisma.DeliberationResultUncheckedCreateInput, 'deliberationId' | 'studentId'>,
  ) {
    return tx.deliberationResult.upsert({
      where: { deliberationId_studentId: key },
      create: { ...key, ...data },
      update: data,
    });
  }

  updateResult(
    tx: TenantTransactionClient,
    id: string,
    data: Prisma.DeliberationResultUncheckedUpdateInput,
  ) {
    return tx.deliberationResult.update({ where: { id }, data });
  }

  /** Document émis pour un résultat (colonnes autorisées par le déclencheur même verrouillé). */
  setResultDocument(
    id: string,
    data: Pick<
      Prisma.DeliberationResultUncheckedUpdateInput,
      'bulletinDocumentId' | 'transcriptDocumentId' | 'attestationDocumentId' | 'diplomaDocumentId'
    >,
  ) {
    return this.prisma.db.deliberationResult.update({ where: { id }, data });
  }

  setMinutesDocument(id: string, minutesDocumentId: string | null) {
    return this.prisma.db.deliberation.update({ where: { id }, data: { minutesDocumentId } });
  }

  /** Documents émis de la délibération (révocation lors d'une réouverture). */
  issuedDocumentIds(deliberationId: string) {
    return this.prisma.db.deliberationResult.findMany({
      where: { deliberationId },
      select: {
        id: true,
        bulletinDocumentId: true,
        transcriptDocumentId: true,
        attestationDocumentId: true,
        diplomaDocumentId: true,
      },
    });
  }

  clearDocuments(deliberationId: string) {
    return this.tx(async (tx) => {
      await tx.deliberationResult.updateMany({
        where: { deliberationId },
        data: {
          bulletinDocumentId: null,
          transcriptDocumentId: null,
          attestationDocumentId: null,
          diplomaDocumentId: null,
        },
      });
      await tx.deliberation.update({
        where: { id: deliberationId },
        data: { minutesDocumentId: null },
      });
    });
  }

  lockResults(tx: TenantTransactionClient, deliberationId: string, at: Date | null) {
    return tx.deliberationResult.updateMany({ where: { deliberationId }, data: { lockedAt: at } });
  }

  /** Déverrouillage (réouverture exceptionnelle) : autorisé par le déclencheur dans cette transaction. */
  async allowReopen(tx: TenantTransactionClient) {
    await tx.$executeRaw`SELECT set_config('educore.deliberation_reopen', 'on', true)`;
  }

  addChange(
    tx: TenantTransactionClient,
    data: Prisma.DeliberationResultChangeUncheckedCreateInput,
  ) {
    return tx.deliberationResultChange.create({ data });
  }

  changes(resultId: string) {
    return this.prisma.db.deliberationResultChange.findMany({
      where: { resultId },
      orderBy: [{ createdAt: 'asc' }],
    });
  }
}

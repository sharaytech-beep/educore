import { Injectable } from '@nestjs/common';
import { addDays, fromZoned } from '@educore/shared';
import type {
  JustificationDto,
  JustificationInput,
  JustificationListQuery,
  PaginatedResult,
  ReviewJustificationInput,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { DomainEventsService } from '../../core/events/domain-events.service';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import {
  AttendanceAudit as A,
  AttendanceEvents as E,
  AttendancePermissions as P,
} from './attendance.permissions';
import { AttendanceRepository, type JustificationRow } from './attendance.repository';

const FILE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Justificatifs d'absence (PRD module 07) : déposés par l'étudiant ou son tuteur (pièce facultative), examinés par la
 * scolarité. Accepté : les absences de la période deviennent « excusées » (correction tracée), les retards sont
 * marqués justifiés ; un appel saisi ensuite sur la période excuse aussi l'absence. Un justificatif traité est figé.
 */
@Injectable()
export class JustificationsService {
  constructor(
    private readonly repository: AttendanceRepository,
    private readonly students: StudentsService,
    private readonly access: TeachersAccess,
    private readonly storage: StorageService,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
  ) {}

  /** Étudiants dont l'utilisateur voit les justificatifs : `null` = tous (droit complet). */
  private async scope(): Promise<string[] | null> {
    if (await this.access.hasFull(P.read)) return null;
    const userId = currentUserId();
    return userId ? this.students.ownStudentIds(userId, 'attendance') : [];
  }

  private async dto(row: JustificationRow): Promise<JustificationDto> {
    const names = await this.repository.userNames([row.createdById, row.reviewedById]);
    return {
      id: row.id,
      studentId: row.studentId,
      studentName: `${row.student.firstName} ${row.student.lastName}`,
      matricule: row.student.matricule,
      fromDate: toIsoDate(row.fromDate),
      toDate: toIsoDate(row.toDate),
      reason: row.reason,
      hasFile: row.fileId !== null,
      status: row.status,
      reviewNote: row.reviewNote,
      reviewedAt: row.reviewedAt?.toISOString() ?? null,
      reviewedByName: row.reviewedById ? (names.get(row.reviewedById) ?? null) : null,
      createdAt: row.createdAt.toISOString(),
      createdByName: row.createdById ? (names.get(row.createdById) ?? null) : null,
      excusedRecords: row._count.records,
    };
  }

  private async visible(id: string): Promise<JustificationRow> {
    const row = await this.repository.findJustification(id);
    if (!row) throw notFound('Justificatif introuvable.');
    const scope = await this.scope();
    if (scope && !scope.includes(row.studentId)) throw notFound('Justificatif introuvable.');
    return row;
  }

  async list(query: JustificationListQuery): Promise<PaginatedResult<JustificationDto>> {
    const scope = await this.scope();
    const where: Prisma.AbsenceJustificationWhereInput = {};
    if (scope) where.studentId = { in: scope };
    if (query.studentId) where.AND = [{ studentId: query.studentId }];
    if (query.status) where.status = query.status;
    if (query.q) {
      where.OR = [
        { student: { lastName: { contains: query.q, mode: 'insensitive' } } },
        { student: { firstName: { contains: query.q, mode: 'insensitive' } } },
        { student: { matricule: { contains: query.q, mode: 'insensitive' } } },
      ];
    }
    const [rows, total] = await this.repository.listJustifications(where, skipTake(query));
    return paginated(await Promise.all(rows.map((r) => this.dto(r))), total, query);
  }

  async get(id: string): Promise<JustificationDto> {
    return this.dto(await this.visible(id));
  }

  async file(id: string): Promise<StoredFileContent> {
    const row = await this.visible(id);
    const file = await this.storage.read(row.fileId);
    if (!file) throw notFound('Pièce introuvable.');
    return file;
  }

  /** Dépôt : l'étudiant pour lui-même, le tuteur pour un enfant lié, ou la scolarité pour tout étudiant visible. */
  async submit(
    input: JustificationInput,
    upload: UploadedImage | undefined,
  ): Promise<JustificationDto> {
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentIds(userId, 'attendance') : [];
    if (!own.includes(input.studentId)) {
      if (!(await this.access.hasFull(P.review))) throw notFound('Étudiant introuvable.');
      await this.students.assertVisible(input.studentId, 'attendance');
    }
    const file =
      upload && upload.size > 0
        ? await this.storage.saveDocument(upload, {
            purpose: 'absence_justification',
            formats: ['pdf', 'jpeg', 'png', 'webp'],
            maxBytes: FILE_MAX_BYTES,
          })
        : null;
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createJustification(tx, {
        institutionId: currentInstitutionId(),
        studentId: input.studentId,
        fromDate: fromIsoDate(input.fromDate),
        toDate: fromIsoDate(input.toDate),
        reason: input.reason,
        fileId: file?.id ?? null,
        createdById: userId,
      });
      await this.audit.log(
        {
          action: A.justificationSubmitted,
          entity: 'absence_justification',
          entityId: created.id,
          after: {
            studentId: input.studentId,
            fromDate: input.fromDate,
            toDate: input.toDate,
            hasFile: !!file,
          },
        },
        tx,
      );
      return created;
    });
    return this.dto(row);
  }

  async review(id: string, input: ReviewJustificationInput): Promise<JustificationDto> {
    const row = await this.visible(id);
    if (row.status !== 'pending') {
      throw conflict('JUSTIFICATION_CLOSED', 'Ce justificatif a déjà été examiné.');
    }
    const timeZone = await this.repository.institutionTimeZone(currentInstitutionId());
    const from = fromZoned(toIsoDate(row.fromDate), '00:00', timeZone);
    const to = fromZoned(addDays(toIsoDate(row.toDate), 1), '00:00', timeZone);
    const approved = input.decision === 'approved';
    await this.repository.tx(async (tx) => {
      const done = await this.repository.reviewJustification(tx, id, {
        status: input.decision,
        reviewNote: input.note ?? null,
        reviewedAt: new Date(),
        reviewedById: currentUserId(),
      });
      if (done.count === 0) {
        throw conflict('JUSTIFICATION_CLOSED', 'Ce justificatif a déjà été examiné.');
      }
      let excused = 0;
      if (approved) {
        for (const r of await this.repository.recordsToExcuse(tx, row.studentId, from, to)) {
          if (r.status === 'absent') {
            await this.repository.createCorrection(tx, {
              institutionId: currentInstitutionId(),
              recordId: r.id,
              oldStatus: r.status,
              newStatus: 'excused',
              oldLateMinutes: null,
              newLateMinutes: null,
              reason: `Justificatif accepté : ${row.reason}`.slice(0, 500),
              createdById: currentUserId(),
            });
            await this.repository.updateRecord(tx, r.id, {
              status: 'excused',
              justificationId: id,
            });
          } else {
            await this.repository.updateRecord(tx, r.id, { justificationId: id });
          }
          excused += 1;
        }
      }
      await this.events.publish(tx, E.justificationReviewed, {
        justificationId: id,
        studentId: row.studentId,
        decision: input.decision,
        excusedRecords: excused,
      });
      await this.audit.log(
        {
          action: approved ? A.justificationApproved : A.justificationRejected,
          entity: 'absence_justification',
          entityId: id,
          before: { status: 'pending' },
          after: { status: input.decision, note: input.note ?? null, excusedRecords: excused },
        },
        tx,
      );
    });
    return this.dto((await this.repository.findJustification(id))!);
  }
}

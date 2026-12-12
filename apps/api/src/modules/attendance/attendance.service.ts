import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { toDataURL } from 'qrcode';
import { addDays, fromZoned, toZoned } from '@educore/shared';
import type {
  AttendanceCorrectionDto,
  AttendanceCourseDto,
  AttendanceSettingsDto,
  AttendanceSettingsInput,
  AttendanceSheetDto,
  AttendanceStatsQuery,
  AttendanceStatsRow,
  AttendanceSummary,
  CorrectRecordInput,
  OpenQrInput,
  QrScanResultDto,
  QrTokenDto,
  ScheduleSessionDto,
  StudentAttendanceDto,
  StudentAttendanceQuery,
  TakeAttendanceInput,
  ThresholdDto,
  ThresholdInput,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  isUniqueViolation,
  notFound,
} from '../../core/common';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { StructureService } from '../academics/structure.service';
import { SchedulesService } from '../schedules/schedules.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import {
  QR_WINDOW_MS,
  checkQrToken,
  newQrSecret,
  parseQrToken,
  qrStatus,
  qrWindow,
  reachedThresholds,
  signQrToken,
  totals,
} from './attendance-rules';
import {
  AttendanceAudit as A,
  AttendanceEvents as E,
  AttendancePermissions as P,
} from './attendance.permissions';
import { AttendanceRepository } from './attendance.repository';

type Session = ScheduleSessionDto & { academicYearId: string };
type AttendanceRow = NonNullable<Awaited<ReturnType<AttendanceRepository['findSession']>>>;

const DEFAULT_SETTINGS: AttendanceSettingsDto = { lockDelayHours: 48, qrLateAfterMinutes: 15 };
/** L'appel peut commencer 30 minutes avant le début de la séance. */
const EARLY_MS = 30 * 60_000;

const badRequest = (code: string, message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, code, message);

function summarize(records: Array<{ status: keyof AttendanceSummary }>): AttendanceSummary {
  const s: AttendanceSummary = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const r of records) s[r.status] += 1;
  return s;
}

function thresholdDto(row: {
  id: string;
  programId: string | null;
  program: { name: string } | null;
  maxAbsences: number | null;
  maxAbsenceRate: number | null;
  maxLates: number | null;
}): ThresholdDto {
  return {
    id: row.id,
    programId: row.programId,
    programName: row.program?.name ?? null,
    maxAbsences: row.maxAbsences,
    maxAbsenceRate: row.maxAbsenceRate,
    maxLates: row.maxLates,
  };
}

/**
 * Module 11 — appel des séances de l'emploi du temps (enseignant affecté, QR dynamique, surveillance), verrouillage
 * après un délai et corrections tracées, totaux et seuils d'alerte, statistiques. Les justificatifs sont dans
 * `JustificationsService`.
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly repository: AttendanceRepository,
    private readonly schedules: SchedulesService,
    private readonly students: StudentsService,
    private readonly structure: StructureService,
    private readonly access: TeachersAccess,
    private readonly events: DomainEventsService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  timeZone(): Promise<string> {
    return this.repository.institutionTimeZone(currentInstitutionId());
  }

  // ─── Règles de l'établissement ───

  async settings(): Promise<AttendanceSettingsDto> {
    const row = await this.repository.settings();
    return row
      ? { lockDelayHours: row.lockDelayHours, qrLateAfterMinutes: row.qrLateAfterMinutes }
      : DEFAULT_SETTINGS;
  }

  async updateSettings(input: AttendanceSettingsInput): Promise<AttendanceSettingsDto> {
    const before = await this.repository.settings();
    const data = { ...input, updatedById: currentUserId() };
    const row = before
      ? await this.repository.updateSettings(before.id, data)
      : await this.repository.createSettings({ ...data, institutionId: currentInstitutionId() });
    await this.audit.log({
      action: A.settingsUpdated,
      entity: 'attendance_settings',
      entityId: row.id,
      before: before
        ? { lockDelayHours: before.lockDelayHours, qrLateAfterMinutes: before.qrLateAfterMinutes }
        : DEFAULT_SETTINGS,
      after: input,
    });
    return { lockDelayHours: row.lockDelayHours, qrLateAfterMinutes: row.qrLateAfterMinutes };
  }

  async thresholds(): Promise<ThresholdDto[]> {
    return (await this.repository.thresholds()).map(thresholdDto);
  }

  async createThreshold(input: ThresholdInput): Promise<ThresholdDto> {
    if (input.programId) await this.structure.program(input.programId);
    try {
      const row = await this.repository.createThreshold({
        institutionId: currentInstitutionId(),
        programId: input.programId ?? null,
        maxAbsences: input.maxAbsences ?? null,
        maxAbsenceRate: input.maxAbsenceRate ?? null,
        maxLates: input.maxLates ?? null,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: A.thresholdCreated,
        entity: 'attendance_threshold',
        entityId: row.id,
        after: thresholdDto(row),
      });
      return thresholdDto(row);
    } catch (error) {
      if (
        isUniqueViolation(error) ||
        String(error).includes('attendance_thresholds_program_unique')
      ) {
        throw conflict(
          'THRESHOLD_EXISTS',
          input.programId
            ? 'Cette formation a déjà ses seuils : modifiez-les.'
            : 'Les seuils par défaut existent déjà : modifiez-les.',
        );
      }
      throw error;
    }
  }

  async updateThreshold(id: string, input: ThresholdInput): Promise<ThresholdDto> {
    const before = await this.repository.findThreshold(id);
    if (!before) throw notFound('Seuil introuvable.');
    const row = await this.repository.updateThreshold(id, {
      maxAbsences: input.maxAbsences ?? null,
      maxAbsenceRate: input.maxAbsenceRate ?? null,
      maxLates: input.maxLates ?? null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.thresholdUpdated,
      entity: 'attendance_threshold',
      entityId: id,
      before: thresholdDto(before),
      after: thresholdDto(row),
    });
    return thresholdDto(row);
  }

  async deleteThreshold(id: string): Promise<void> {
    const before = await this.repository.findThreshold(id);
    if (!before) throw notFound('Seuil introuvable.');
    await this.repository.deleteThreshold(id);
    await this.audit.log({
      action: A.thresholdDeleted,
      entity: 'attendance_threshold',
      entityId: id,
      before: thresholdDto(before),
    });
  }

  // ─── Accès à une séance ───

  private async scheduleSession(id: string): Promise<Session> {
    const s = await this.schedules.sessionForAttendance(id);
    if (!s) throw notFound('Séance introuvable.');
    return s;
  }

  /** L'utilisateur est l'enseignant de la séance, ou un enseignant affecté à la classe pour cette matière. */
  private async isSessionTeacher(s: Session): Promise<boolean> {
    const own = await this.access.ownTeacherId();
    if (!own) return false;
    return own === s.teacherId || this.access.teacherCanAccess(s.classId, s.subjectId);
  }

  private can(permission: string): boolean {
    return currentContext().permissions?.has(permission) ?? false;
  }

  /** Lecture de la feuille : enseignant de la séance, ou droit complet de lecture ; sinon 404. */
  private async readable(s: Session): Promise<{ teacher: boolean }> {
    const teacher = await this.isSessionTeacher(s);
    if (!teacher && !(await this.access.hasFull(P.read))) throw notFound('Séance introuvable.');
    return { teacher };
  }

  /** Crée l'appel de la séance au premier besoin (feuille, QR) ; une seule fois même en cas de requêtes simultanées. */
  private async ensureSession(s: Session): Promise<AttendanceRow> {
    const existing = await this.repository.findSessionBySchedule(s.id);
    if (existing) return existing;
    const { lockDelayHours } = await this.settings();
    const endsAt = new Date(s.endsAt);
    try {
      return await this.repository.createSession({
        institutionId: currentInstitutionId(),
        scheduleSessionId: s.id,
        academicYearId: s.academicYearId,
        classId: s.classId,
        subjectId: s.subjectId,
        teacherId: s.teacherId,
        startsAt: new Date(s.startsAt),
        endsAt,
        locksAt: new Date(endsAt.getTime() + lockDelayHours * 3_600_000),
        qrSecret: newQrSecret(),
        createdById: currentUserId(),
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const again = await this.repository.findSessionBySchedule(s.id);
      if (!again) throw error;
      return again;
    }
  }

  // ─── Feuille d'appel ───

  async sheet(scheduleSessionId: string): Promise<AttendanceSheetDto> {
    const s = await this.scheduleSession(scheduleSessionId);
    const { teacher } = await this.readable(s);
    return this.buildSheet(s, teacher);
  }

  private async buildSheet(s: Session, teacher: boolean): Promise<AttendanceSheetDto> {
    const [row, roster, settings] = await Promise.all([
      this.repository.findSessionBySchedule(s.id),
      this.students.classRoster(s.classId),
      this.settings(),
    ]);
    const records = row ? await this.repository.records(row.id) : [];
    const byStudent = new Map(records.map((r) => [r.studentId, r]));
    const names = await this.repository.userNames([row?.takenById]);
    const locksAt =
      row?.locksAt ?? new Date(new Date(s.endsAt).getTime() + settings.lockDelayHours * 3_600_000);
    const now = new Date();
    const locked = now >= locksAt;
    return {
      session: s,
      attendanceSessionId: row?.id ?? null,
      takenAt: row?.takenAt?.toISOString() ?? null,
      takenByName: row?.takenById ? (names.get(row.takenById) ?? null) : null,
      locksAt: locksAt.toISOString(),
      locked,
      canTake: teacher && this.can(P.take) && !locked && s.status !== 'cancelled',
      canCorrect: this.can(P.correct),
      qrOpenUntil: row?.qrOpenUntil && row.qrOpenUntil > now ? row.qrOpenUntil.toISOString() : null,
      students: roster.map((st) => {
        const r = byStudent.get(st.id);
        return {
          studentId: st.id,
          matricule: st.matricule,
          firstName: st.firstName,
          lastName: st.lastName,
          hasPhoto: st.hasPhoto,
          recordId: r?.id ?? null,
          status: r?.status ?? null,
          lateMinutes: r?.lateMinutes ?? null,
          method: r?.method ?? null,
          note: r?.note ?? null,
          justified: !!r?.justificationId,
          corrections: r?._count.corrections ?? 0,
        };
      }),
      summary: summarize(records),
    };
  }

  /**
   * Appel par l'enseignant affecté (`teacher`) ou saisie de surveillance (`supervisor`, droit
   * attendance.record.correct, D-43). Modifiable jusqu'au verrouillage ; ensuite, corrections tracées uniquement.
   */
  async take(
    scheduleSessionId: string,
    input: TakeAttendanceInput,
    mode: 'teacher' | 'supervisor',
  ): Promise<AttendanceSheetDto> {
    const s = await this.scheduleSession(scheduleSessionId);
    const teacher = await this.isSessionTeacher(s);
    if (mode === 'teacher' && !teacher) throw notFound('Séance introuvable.');
    if (s.status === 'cancelled') {
      throw conflict('SESSION_CANCELLED', 'Cette séance est annulée : pas d’appel.');
    }
    const now = new Date();
    if (now.getTime() < new Date(s.startsAt).getTime() - EARLY_MS) {
      throw conflict(
        'ATTENDANCE_TOO_EARLY',
        'L’appel s’ouvre 30 minutes avant le début de la séance.',
      );
    }
    const roster = new Set((await this.students.classRoster(s.classId)).map((st) => st.id));
    const seen = new Set<string>();
    for (const r of input.records) {
      if (!roster.has(r.studentId)) {
        throw badRequest(
          'NOT_IN_CLASS',
          'Un étudiant de la liste n’est pas inscrit dans cette classe.',
        );
      }
      if (seen.has(r.studentId)) {
        throw badRequest('DUPLICATE_STUDENT', 'Un étudiant figure deux fois dans l’appel.');
      }
      seen.add(r.studentId);
    }
    const row = await this.ensureSession(s);
    if (now >= row.locksAt) {
      throw conflict(
        'ATTENDANCE_LOCKED',
        'L’appel est verrouillé : toute modification passe par une correction motivée.',
      );
    }
    const timeZone = await this.timeZone();
    const day = fromIsoDate(toZoned(new Date(s.startsAt), timeZone).date);
    const method = mode === 'supervisor' ? 'supervisor' : 'manual';

    const changed = await this.repository.tx(async (tx) => {
      const existing = new Map(
        (await this.repository.records(row.id, tx)).map((r) => [r.studentId, r]),
      );
      const absentIds = input.records.filter((r) => r.status === 'absent').map((r) => r.studentId);
      const covering = new Map(
        (await this.repository.approvedCovering(tx, absentIds, day)).map((j) => [
          j.studentId,
          j.id,
        ]),
      );
      const creates: Prisma.AttendanceRecordCreateManyInput[] = [];
      let updates = 0;
      for (const r of input.records) {
        const justificationId = r.status === 'absent' ? (covering.get(r.studentId) ?? null) : null;
        const status = justificationId ? 'excused' : r.status;
        const lateMinutes = status === 'late' ? (r.lateMinutes ?? null) : null;
        const before = existing.get(r.studentId);
        if (!before) {
          creates.push({
            institutionId: currentInstitutionId(),
            attendanceSessionId: row.id,
            studentId: r.studentId,
            status,
            lateMinutes,
            method,
            note: r.note ?? null,
            justificationId,
            recordedById: currentUserId(),
          });
          continue;
        }
        if (
          before.status === status &&
          before.lateMinutes === lateMinutes &&
          before.note === (r.note ?? null)
        ) {
          continue;
        }
        // Un pointage QR « présent » n'est pas écrasé par un « absent » de l'appel : l'enseignant corrige au besoin
        // explicitement (le QR prouve la présence). Les autres changements remplacent la ligne avant verrouillage.
        if (before.method === 'qr' && status === 'absent') continue;
        await this.repository.updateRecord(tx, before.id, {
          status,
          lateMinutes,
          note: r.note ?? null,
          method,
          justificationId: justificationId ?? before.justificationId,
          recordedById: currentUserId(),
          recordedAt: new Date(),
        });
        updates += 1;
      }
      if (creates.length) await this.repository.createRecords(tx, creates);
      await this.repository.updateSession(
        row.id,
        { takenAt: new Date(), takenById: currentUserId() },
        tx,
      );
      const absent = input.records.filter((r) => r.status === 'absent').length;
      await this.events.publish(tx, E.taken, {
        attendanceSessionId: row.id,
        scheduleSessionId: s.id,
        classId: s.classId,
        subjectId: s.subjectId,
        method,
        absentStudentIds: absentIds,
      });
      await this.audit.log(
        {
          action: A.taken,
          entity: 'attendance_session',
          entityId: row.id,
          after: {
            scheduleSessionId: s.id,
            method,
            created: creates.length,
            updated: updates,
            absent,
            late: input.records.filter((r) => r.status === 'late').length,
          },
        },
        tx,
      );
      return input.records
        .filter((r) => r.status === 'absent' || r.status === 'late')
        .map((r) => r.studentId);
    });
    await this.evaluateThresholds(changed, s.academicYearId);
    return this.buildSheet(s, teacher);
  }

  // ─── Corrections tracées ───

  async correct(recordId: string, input: CorrectRecordInput): Promise<AttendanceSheetDto> {
    const record = await this.repository.findRecord(recordId);
    if (!record) throw notFound('Ligne d’appel introuvable.');
    const s = await this.scheduleSession(record.attendanceSession.scheduleSessionId);
    const lateMinutes = input.status === 'late' ? (input.lateMinutes ?? null) : null;
    if (record.status === input.status && record.lateMinutes === lateMinutes) {
      throw badRequest('NOTHING_TO_CHANGE', 'Le statut est déjà celui-ci.');
    }
    await this.repository.tx(async (tx) => {
      await this.repository.createCorrection(tx, {
        institutionId: currentInstitutionId(),
        recordId,
        oldStatus: record.status,
        newStatus: input.status,
        oldLateMinutes: record.lateMinutes,
        newLateMinutes: lateMinutes,
        reason: input.reason,
        createdById: currentUserId(),
      });
      await this.repository.updateRecord(tx, recordId, {
        status: input.status,
        lateMinutes,
        recordedById: currentUserId(),
        recordedAt: new Date(),
      });
      await this.audit.log(
        {
          action: A.corrected,
          entity: 'attendance_record',
          entityId: recordId,
          before: { status: record.status, lateMinutes: record.lateMinutes },
          after: { status: input.status, lateMinutes, reason: input.reason },
        },
        tx,
      );
    });
    await this.evaluateThresholds([record.studentId], record.attendanceSession.academicYearId);
    return this.buildSheet(s, await this.isSessionTeacher(s));
  }

  async corrections(recordId: string): Promise<AttendanceCorrectionDto[]> {
    const record = await this.repository.findRecord(recordId);
    if (!record) throw notFound('Ligne d’appel introuvable.');
    await this.readable(await this.scheduleSession(record.attendanceSession.scheduleSessionId));
    const rows = await this.repository.corrections(recordId);
    const names = await this.repository.userNames(rows.map((r) => r.createdById));
    return rows.map((r) => ({
      id: r.id,
      oldStatus: r.oldStatus,
      newStatus: r.newStatus,
      oldLateMinutes: r.oldLateMinutes,
      newLateMinutes: r.newLateMinutes,
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
      createdByName: r.createdById ? (names.get(r.createdById) ?? null) : null,
    }));
  }

  // ─── QR dynamique (D-44) ───

  async openQr(scheduleSessionId: string, input: OpenQrInput): Promise<QrTokenDto> {
    const s = await this.scheduleSession(scheduleSessionId);
    if (!(await this.isSessionTeacher(s))) throw notFound('Séance introuvable.');
    if (s.status === 'cancelled') {
      throw conflict('SESSION_CANCELLED', 'Cette séance est annulée : pas d’appel.');
    }
    const now = new Date();
    if (now.getTime() < new Date(s.startsAt).getTime() - EARLY_MS || now > new Date(s.endsAt)) {
      throw conflict(
        'QR_OUTSIDE_SESSION',
        'Le pointage par QR s’ouvre pendant la séance (dès 30 minutes avant son début).',
      );
    }
    const row = await this.ensureSession(s);
    if (now >= row.locksAt) throw conflict('ATTENDANCE_LOCKED', 'L’appel est verrouillé.');
    const openUntil = new Date(
      Math.min(now.getTime() + input.minutes * 60_000, row.locksAt.getTime()),
    );
    const updated = await this.repository.updateSession(row.id, { qrOpenUntil: openUntil });
    await this.audit.log({
      action: A.qrOpened,
      entity: 'attendance_session',
      entityId: row.id,
      after: { qrOpenUntil: openUntil.toISOString() },
    });
    return this.token(updated, now);
  }

  async currentQr(scheduleSessionId: string): Promise<QrTokenDto> {
    const s = await this.scheduleSession(scheduleSessionId);
    if (!(await this.isSessionTeacher(s))) throw notFound('Séance introuvable.');
    const row = await this.repository.findSessionBySchedule(s.id);
    const now = new Date();
    if (!row?.qrOpenUntil || row.qrOpenUntil <= now) {
      throw conflict('QR_CLOSED', 'Le pointage par QR est fermé pour cette séance.');
    }
    return this.token(row, now);
  }

  async closeQr(scheduleSessionId: string): Promise<void> {
    const s = await this.scheduleSession(scheduleSessionId);
    if (!(await this.isSessionTeacher(s))) throw notFound('Séance introuvable.');
    const row = await this.repository.findSessionBySchedule(s.id);
    if (row?.qrOpenUntil) await this.repository.updateSession(row.id, { qrOpenUntil: null });
  }

  /** Le QR contient l'adresse de la page de pointage : l'appareil photo du téléphone l'ouvre directement. */
  private async token(row: AttendanceRow, now: Date): Promise<QrTokenDto> {
    const window = qrWindow(now);
    const token = signQrToken(row.id, row.qrSecret, window);
    const url = `${this.env.APP_URL.replace(/\/$/, '')}/pointer?t=${encodeURIComponent(token)}`;
    return {
      token,
      image: await toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: 'M' }),
      expiresAt: new Date((window + 1) * QR_WINDOW_MS).toISOString(),
      openUntil: row.qrOpenUntil!.toISOString(),
    };
  }

  /**
   * Pointage par l'étudiant connecté : jeton signé de la fenêtre courante (ou de la précédente), QR ouvert, appel non
   * verrouillé, étudiant inscrit dans la classe ; un seul pointage par étudiant et par séance (rejeu refusé).
   */
  async scan(token: string): Promise<QrScanResultDto> {
    const parsed = parseQrToken(token);
    const invalid = () => badRequest('QR_INVALID', 'Ce QR code n’est pas valide.');
    if (!parsed) throw invalid();
    const row = await this.repository.findSession(parsed.sessionId);
    if (!row) throw invalid();
    const now = new Date();
    const check = checkQrToken(parsed, row.qrSecret, now);
    if (check === 'invalid') throw invalid();
    if (check === 'expired') {
      throw conflict('QR_EXPIRED', 'Ce QR code a expiré : scannez celui affiché maintenant.');
    }
    if (!row.qrOpenUntil || row.qrOpenUntil <= now) {
      throw conflict('QR_CLOSED', 'Le pointage par QR est fermé pour cette séance.');
    }
    if (now >= row.locksAt) throw conflict('ATTENDANCE_LOCKED', 'L’appel est verrouillé.');
    const userId = currentUserId();
    const own = userId ? await this.students.ownStudentIds(userId, 'attendance') : [];
    const roster = new Set((await this.students.classRoster(row.classId)).map((st) => st.id));
    // Un parent n'émarge pas pour son enfant : seul le dossier lié au compte (étudiant) compte.
    const studentId = own.find((id) => roster.has(id));
    if (!studentId) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'NOT_IN_CLASS',
        'Vous n’êtes pas inscrit dans la classe de cette séance.',
      );
    }
    const s = await this.scheduleSession(row.scheduleSessionId);
    const { qrLateAfterMinutes } = await this.settings();
    const result = qrStatus(row.startsAt, now, qrLateAfterMinutes);
    const final = await this.repository.tx(async (tx) => {
      try {
        await this.repository.createQrScan(tx, {
          institutionId: currentInstitutionId(),
          attendanceSessionId: row.id,
          studentId,
          window: BigInt(parsed.window),
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw conflict(
            'QR_ALREADY_USED',
            'Votre présence est déjà enregistrée pour cette séance.',
          );
        }
        throw error;
      }
      const existing = (await this.repository.records(row.id, tx)).find(
        (r) => r.studentId === studentId,
      );
      if (existing && existing.status !== 'absent') {
        return { status: existing.status, lateMinutes: existing.lateMinutes };
      }
      if (existing) {
        await this.repository.updateRecord(tx, existing.id, {
          ...result,
          method: 'qr',
          recordedById: userId,
          recordedAt: now,
        });
      } else {
        await this.repository.createRecords(tx, [
          {
            institutionId: currentInstitutionId(),
            attendanceSessionId: row.id,
            studentId,
            ...result,
            method: 'qr',
            recordedById: userId,
          },
        ]);
      }
      return result;
    });
    if (final.status === 'late') await this.evaluateThresholds([studentId], row.academicYearId);
    return {
      status: final.status,
      lateMinutes: final.lateMinutes,
      subjectName: s.subjectName,
      className: s.className,
      date: s.date,
      startTime: s.startTime,
    };
  }

  // ─── Cours du jour ───

  private async withState(sessions: ScheduleSessionDto[]): Promise<AttendanceCourseDto[]> {
    const rows = await this.repository.sessionsWithRecords(sessions.map((s) => s.id));
    const byId = new Map(rows.map((r) => [r.scheduleSessionId, r]));
    return sessions.map((session) => {
      const r = byId.get(session.id);
      return {
        session,
        attendanceSessionId: r?.id ?? null,
        takenAt: r?.takenAt?.toISOString() ?? null,
        locksAt: r?.locksAt.toISOString() ?? null,
        summary: r?.takenAt ? summarize(r.records) : null,
      };
    });
  }

  private async today(date: string | undefined): Promise<string> {
    return date ?? toZoned(new Date(), await this.timeZone()).date;
  }

  /** « Mes cours du jour » : les séances de l'enseignant connecté et l'état de leur appel. */
  async myCourses(date?: string): Promise<AttendanceCourseDto[]> {
    const own = await this.access.ownTeacherId();
    if (!own) return [];
    const day = await this.today(date);
    const sessions = await this.schedules.calendar({
      from: day,
      to: day,
      teacherId: own,
      includeCancelled: false,
    });
    return this.withState(sessions.filter((s) => s.teacherId === own));
  }

  /** Interface de surveillance : toutes les séances d'une journée (toutes classes, ou une classe). */
  async supervisorDay(date?: string, classId?: string): Promise<AttendanceCourseDto[]> {
    const day = await this.today(date);
    const sessions = await this.schedules.calendar({
      from: day,
      to: day,
      ...(classId ? { classId } : {}),
      includeCancelled: false,
    });
    return this.withState(sessions);
  }

  // ─── Dossier étudiant (scénario 4) ───

  async studentAttendance(
    studentId: string,
    query: StudentAttendanceQuery,
  ): Promise<StudentAttendanceDto> {
    await this.students.assertVisible(studentId, 'attendance');
    const academicYearId =
      query.academicYearId ?? (await this.students.activeEnrollment(studentId))?.academicYearId;
    const [rows, alerts, timeZone] = await Promise.all([
      this.repository.studentRecords(studentId, academicYearId),
      this.repository.alerts(studentId, academicYearId),
      this.timeZone(),
    ]);
    const subjects = await this.structure.subjectNames(
      rows.map((r) => r.attendanceSession.subjectId),
    );
    return {
      studentId,
      totals: totals(rows),
      records: rows.map((r) => {
        const start = toZoned(r.attendanceSession.startsAt, timeZone);
        return {
          id: r.id,
          date: start.date,
          startTime: start.time,
          endTime: toZoned(r.attendanceSession.endsAt, timeZone).time,
          subjectName: subjects.get(r.attendanceSession.subjectId) ?? '—',
          status: r.status,
          lateMinutes: r.lateMinutes,
          method: r.method,
          justified: !!r.justificationId,
          corrected: r._count.corrections > 0,
        };
      }),
      alerts: alerts.map((a) => ({
        kind: a.kind as StudentAttendanceDto['alerts'][number]['kind'],
        value: a.value,
        threshold: a.threshold,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  }

  // ─── Seuils (D-45) ───

  /**
   * Après chaque écriture : compare les totaux de l'année aux seuils de la formation de l'étudiant (ou par défaut)
   * et émet `attendance.threshold_reached` une seule fois par étudiant, année et type de seuil.
   */
  async evaluateThresholds(studentIds: string[], academicYearId: string): Promise<void> {
    for (const studentId of [...new Set(studentIds)]) {
      const enrollment = await this.students.activeEnrollment(studentId);
      const rule = await this.repository.thresholdFor(enrollment?.programId ?? null);
      if (!rule) continue;
      await this.repository.tx(async (tx) => {
        const t = totals(await this.repository.statusesOf(studentId, academicYearId, tx));
        const already = new Set(
          (await this.repository.existingAlerts(studentId, academicYearId, tx)).map((a) => a.kind),
        );
        const fresh = reachedThresholds(t, rule).filter((r) => !already.has(r.kind));
        if (fresh.length === 0) return;
        await this.repository.createAlerts(
          tx,
          fresh.map((f) => ({
            institutionId: currentInstitutionId(),
            studentId,
            academicYearId,
            kind: f.kind,
            value: f.value,
            threshold: f.threshold,
          })),
        );
        for (const f of fresh) {
          await this.events.publish(tx, E.thresholdReached, {
            studentId,
            academicYearId,
            programId: enrollment?.programId ?? null,
            ...f,
          });
        }
      });
    }
  }

  // ─── Statistiques ───

  async stats(query: AttendanceStatsQuery): Promise<AttendanceStatsRow[]> {
    const where: Prisma.AttendanceSessionWhereInput = { takenAt: { not: null } };
    if (!(await this.access.hasFull(P.read))) {
      // Enseignant : les classes de ses affectations en cours.
      where.classId = { in: await this.access.assignedClassIds() };
    }
    if (query.academicYearId) where.academicYearId = query.academicYearId;
    if (query.classId) where.AND = [{ classId: query.classId }];
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.from || query.to) {
      const timeZone = await this.timeZone();
      where.startsAt = {
        ...(query.from ? { gte: fromZoned(query.from, '00:00', timeZone) } : {}),
        ...(query.to ? { lt: fromZoned(addDays(query.to, 1), '00:00', timeZone) } : {}),
      };
    }
    const rows = await this.repository.statsRows(where);
    const groups = new Map<string, { label: string; statuses: Array<{ status: 'present' }> }>();
    for (const session of rows) {
      for (const r of session.records) {
        const key =
          query.groupBy === 'class'
            ? session.classId
            : query.groupBy === 'subject'
              ? session.subjectId
              : r.studentId;
        const label =
          query.groupBy === 'student'
            ? `${r.student.lastName} ${r.student.firstName} (${r.student.matricule})`
            : '';
        const group = groups.get(key) ?? { label, statuses: [] };
        group.statuses.push({ status: r.status as 'present' });
        groups.set(key, group);
      }
    }
    const labels =
      query.groupBy === 'class'
        ? await this.structure.classNames([...groups.keys()])
        : query.groupBy === 'subject'
          ? await this.structure.subjectNames([...groups.keys()])
          : null;
    return [...groups.entries()]
      .map(([key, g]) => ({
        key,
        label: labels ? (labels.get(key) ?? '—') : g.label,
        ...totals(g.statuses),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }
}

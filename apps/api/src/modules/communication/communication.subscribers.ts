import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { TenantTransactionClient } from '@educore/database';
import { DEFAULT_TIMEZONE, formatFcfa } from '@educore/shared';
import { ATTENDANCE_ALERT_LABELS, type AttendanceAlertKind } from '@educore/validation';
import {
  DomainEventsService,
  type DomainEventEnvelope,
} from '../../core/events/domain-events.service';
import { COMMUNICATION_CONSUMER } from './communication.permissions';
import { CommunicationRepository } from './communication.repository';
import {
  CommunicationService,
  type GuardianFlag,
  type PortalSection,
  type Recipient,
} from './communication.service';

type Tx = TenantTransactionClient;

const amount = (v: string | number | bigint) => formatFcfa(v, { withUnit: false });

const SCHEDULE_CHANGES: Record<string, string> = {
  created: 'séance(s) ajoutée(s)',
  moved: 'séance déplacée',
  room_changed: 'changement de salle',
  replaced: 'changement d’enseignant',
  cancelled: 'séance annulée',
};

/**
 * Abonnements du module 16 aux événements métier déjà émis par les autres modules. Chaque abonné calcule les
 * destinataires (étudiant, tuteurs autorisés selon le sujet, enseignants, responsables) et les variables, puis
 * passe par CommunicationService.dispatch dans la transaction de distribution de l'événement (pas de doublon).
 */
@Injectable()
export class CommunicationSubscribers implements OnModuleInit {
  constructor(
    private readonly events: DomainEventsService,
    private readonly repository: CommunicationRepository,
    private readonly communication: CommunicationService,
  ) {}

  onModuleInit(): void {
    const on = <P>(type: string, handle: (e: DomainEventEnvelope<P>, tx: Tx) => Promise<void>) =>
      this.events.subscribe<P>(type, COMMUNICATION_CONSUMER, handle);

    on<{
      studentId: string;
      programId: string;
      levelId: string;
      academicYearId: string;
      isSecondary?: boolean;
    }>('students.enrollment_created', async (e, tx) => {
      const [program, level, year] = await this.repository.placement(e.payload, tx);
      await this.toStudents(tx, 'students.enrollment_created', [e.payload.studentId], null, '', {
        values: {
          formation: program?.name ?? '',
          niveau: level?.name ?? '',
          annee: year?.name ?? '',
        },
        sourceId: e.id,
      });
    });

    on<{
      paymentId: string;
      reference: string;
      studentId: string;
      amount: string;
      studentBalance?: string;
      paidOn?: string;
    }>('finance.payment_received', async (e, tx) => {
      const tz = await this.timezone(tx, e.institutionId);
      await this.toStudents(
        tx,
        'finance.payment_received',
        [e.payload.studentId],
        'finance',
        'finances',
        {
          values: {
            montant: amount(e.payload.amount),
            reference: e.payload.reference,
            solde: e.payload.studentBalance !== undefined ? amount(e.payload.studentBalance) : '',
            date: e.payload.paidOn
              ? e.payload.paidOn.split('-').reverse().join('/')
              : e.occurredAt.toLocaleDateString('fr-SN', { timeZone: tz }),
          },
          sourceId: e.id,
        },
      );
    });

    on<{
      studentId: string;
      amount: string;
      method: string;
      transactionReference: string;
      reason: string;
    }>('finance.payment_declaration_rejected', async (e, tx) => {
      await this.toStudents(
        tx,
        'finance.payment_declaration_rejected',
        [e.payload.studentId],
        'finance',
        'finances',
        {
          values: {
            montant: amount(e.payload.amount),
            mode: e.payload.method,
            transaction: e.payload.transactionReference,
            motif: e.payload.reason,
          },
          sourceId: e.id,
        },
      );
    });

    on<{
      studentId: string;
      invoiceNumber: string | null;
      dueDate: string;
      remaining: string;
      daysLate: number;
    }>('finance.payment_overdue', async (e, tx) => {
      await this.toStudents(
        tx,
        'finance.payment_overdue',
        [e.payload.studentId],
        'finance',
        'finances',
        {
          values: {
            montant: amount(e.payload.remaining),
            facture: e.payload.invoiceNumber ?? '',
            echeance: e.payload.dueDate.split('-').reverse().join('/'),
            jours: e.payload.daysLate,
          },
          sourceId: e.id,
        },
      );
    });

    on<{
      assessmentId: string;
      classId: string;
      subjectId: string | null;
      teachingUnitId: string | null;
    }>('grades.assessment_validated', async (e, tx) => {
      const [assessment, klass, subject, unit, studentIds] = await Promise.all([
        this.repository.assessment(e.payload.assessmentId, tx),
        this.repository.className(e.payload.classId, tx),
        this.repository.subjectName(e.payload.subjectId, tx),
        this.repository.unitName(e.payload.teachingUnitId, tx),
        this.repository.classStudentIds(e.payload.classId, tx),
      ]);
      await this.toStudents(tx, 'grades.assessment_validated', studentIds, 'results', 'notes', {
        values: {
          evaluation: assessment?.title ?? '',
          matiere: subject?.name ?? unit?.name ?? '',
          classe: klass?.name ?? '',
        },
        sourceId: e.id,
      });
    });

    on<{ deliberationId: string; classId: string; studentIds: string[] }>(
      'results.published',
      async (e, tx) => {
        const [deliberation, klass] = await Promise.all([
          this.repository.deliberation(e.payload.deliberationId, tx),
          this.repository.className(e.payload.classId, tx),
        ]);
        await this.toStudents(tx, 'results.published', e.payload.studentIds, 'results', 'notes', {
          values: { deliberation: deliberation?.title ?? '', classe: klass?.name ?? '' },
          sourceId: e.id,
        });
      },
    );

    on<{ attendanceSessionId: string; subjectId: string; absentStudentIds?: string[] }>(
      'attendance.taken',
      async (e, tx) => {
        const absent = e.payload.absentStudentIds ?? [];
        if (absent.length === 0) return;
        const [session, subject, tz] = await Promise.all([
          this.repository.attendanceSession(e.payload.attendanceSessionId, tx),
          this.repository.subjectName(e.payload.subjectId, tx),
          this.timezone(tx, e.institutionId),
        ]);
        const at = session?.startsAt ?? e.occurredAt;
        await this.toStudents(tx, 'attendance.absence_recorded', absent, 'attendance', 'absences', {
          values: {
            matiere: subject?.name ?? '',
            date: at.toLocaleDateString('fr-SN', { timeZone: tz }),
            heure: at.toLocaleTimeString('fr-SN', {
              timeZone: tz,
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
          sourceId: e.id,
        });
      },
    );

    on<{ studentId: string; kind: AttendanceAlertKind; value: number; threshold: number }>(
      'attendance.threshold_reached',
      async (e, tx) => {
        const percent = e.payload.kind === 'absence_rate' ? ' %' : '';
        await this.toStudents(
          tx,
          'attendance.threshold_reached',
          [e.payload.studentId],
          'attendance',
          'absences',
          {
            values: {
              indicateur: ATTENDANCE_ALERT_LABELS[e.payload.kind] ?? e.payload.kind,
              valeur: `${e.payload.value}${percent}`,
              seuil: `${e.payload.threshold}${percent}`,
            },
            sourceId: e.id,
          },
        );
      },
    );

    on<{
      change: string;
      classId: string;
      sessionIds: string[];
      teacherIds?: string[];
      before?: { date: string; startTime: string };
    }>('schedule.changed', async (e, tx) => {
      const [klass, studentIds, teachers] = await Promise.all([
        this.repository.className(e.payload.classId, tx),
        this.repository.classStudentIds(e.payload.classId, tx),
        this.repository.teachers(e.payload.teacherIds ?? [], tx),
      ]);
      const label = SCHEDULE_CHANGES[e.payload.change] ?? 'emploi du temps modifié';
      const when = e.payload.before
        ? ` (${e.payload.before.date.split('-').reverse().join('/')} ${e.payload.before.startTime})`
        : '';
      const students = await this.repository.studentAudience(studentIds, tx);
      const users = await this.userEmails(tx, [
        ...students.map((s) => s.userId),
        ...teachers.map((t) => t.userId),
      ]);
      const recipients: Recipient[] = [
        ...students.map((s) => ({
          userId: s.userId,
          firstName: s.firstName,
          lastName: s.lastName,
          email: s.email ?? (s.userId ? users.get(s.userId) : null),
          phone: s.phone,
          link: '/etudiant/emploi-du-temps',
        })),
        ...teachers.map((t) => ({
          userId: t.userId,
          firstName: t.firstName,
          lastName: t.lastName,
          email: t.email ?? (t.userId ? users.get(t.userId) : null),
          phone: t.phone,
          link: '/enseignant/emploi-du-temps',
        })),
      ];
      await this.communication.dispatch(tx, {
        eventKey: 'schedule.changed',
        recipients,
        values: {
          classe: klass?.name ?? '',
          changement: `${label}${when}`,
          seances: e.payload.sessionIds.length,
        },
        link: '/emplois-du-temps',
        sourceId: e.id,
      });
    });

    on<{
      userId: string | null;
      firstName: string;
      lastName: string;
      email: string | null;
      phone: string | null;
      leaveType: string;
      startDate: string;
      endDate: string;
      days: number;
      decision: 'approved' | 'rejected';
      note: string | null;
    }>('hr.leave_decided', async (e, tx) => {
      const p = e.payload;
      const users = await this.userEmails(tx, [p.userId]);
      await this.communication.dispatch(tx, {
        eventKey: 'hr.leave_decided',
        recipients: [
          {
            userId: p.userId,
            firstName: p.firstName,
            lastName: p.lastName,
            email: p.email ?? (p.userId ? users.get(p.userId) : null),
            phone: p.phone,
            link: '/mes-conges',
          },
        ],
        values: {
          conge: p.leaveType,
          debut: p.startDate.split('-').reverse().join('/'),
          fin: p.endDate.split('-').reverse().join('/'),
          jours: p.days,
          decision: p.decision === 'approved' ? 'accordé' : 'refusé',
          motif: p.note ? `Motif : ${p.note}` : '',
        },
        link: '/mes-conges',
        sourceId: e.id,
      });
    });

    on<{
      incidentId: string;
      reporterId: string;
      reporterName: string;
      title: string;
      place: string;
      priority: string;
    }>('facilities.incident_reported', async (e, tx) => {
      const p = e.payload;
      const ids = (
        await this.repository.usersWithPermission(
          e.institutionId,
          'facilities.equipment.manage',
          tx,
        )
      ).filter((id) => id !== p.reporterId);
      const users = await this.repository.users(ids, tx);
      if (users.length === 0) return;
      await this.communication.dispatch(tx, {
        eventKey: 'facilities.incident_reported',
        recipients: users.map((u) => ({
          userId: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          phone: null,
          link: '/infrastructures/incidents',
        })),
        values: {
          incident: p.title,
          lieu: p.place,
          priorite: p.priority.toLowerCase(),
          declarant: p.reporterName,
        },
        link: '/infrastructures/incidents',
        sourceId: e.id,
      });
    });

    on<{
      userId: string;
      firstName: string;
      lastName: string;
      email: string;
      title: string;
      outcome: 'resolved' | 'rejected';
      resolution: string;
    }>('facilities.incident_closed', async (e, tx) => {
      const p = e.payload;
      await this.communication.dispatch(tx, {
        eventKey: 'facilities.incident_closed',
        recipients: [
          {
            userId: p.userId,
            firstName: p.firstName,
            lastName: p.lastName,
            email: p.email,
            phone: null,
            link: '/incidents',
          },
        ],
        values: {
          incident: p.title,
          etat: p.outcome === 'resolved' ? 'résolu' : 'classé sans suite',
          reponse: p.resolution,
        },
        link: '/incidents',
        sourceId: e.id,
      });
    });

    on<{
      title: string;
      kind: string;
      organization: string;
      location: string | null;
      recipientIds: string[];
    }>('alumni.offer_published', async (e, tx) => {
      const p = e.payload;
      const users = await this.repository.users(p.recipientIds, tx);
      if (users.length === 0) return;
      await this.communication.dispatch(tx, {
        eventKey: 'alumni.offer_published',
        recipients: users.map((u) => ({
          userId: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          phone: null,
          link: '/etudiant/anciens/offres',
        })),
        values: {
          offre: p.title,
          type: p.kind === 'internship' ? 'stage' : 'emploi',
          organisation: p.organization,
          lieu: p.location ?? 'lieu à préciser',
        },
        link: '/etudiant/anciens/offres',
        sourceId: e.id,
      });
    });

    on<{ studentId: string; documentName: string; number: string }>(
      'documents.issued',
      async (e, tx) => {
        await this.toStudents(
          tx,
          'documents.issued',
          [e.payload.studentId],
          'student_only',
          'documents',
          {
            values: { document: e.payload.documentName, numero: e.payload.number },
            sourceId: e.id,
          },
        );
      },
    );

    on<{
      classId: string;
      subjectId: string | null;
      title: string;
      kind: 'material' | 'exercise';
      dueAt: string | null;
    }>('academics.material_published', async (e, tx) => {
      const [studentIds, subject, tz] = await Promise.all([
        this.repository.classStudentIds(e.payload.classId, tx),
        this.repository.subjectName(e.payload.subjectId, tx),
        this.timezone(tx, e.institutionId),
      ]);
      const due = e.payload.dueAt
        ? `à rendre avant le ${new Intl.DateTimeFormat('fr-FR', {
            timeZone: tz,
            dateStyle: 'short',
            timeStyle: 'short',
          }).format(new Date(e.payload.dueAt))}`
        : '';
      await this.toStudents(
        tx,
        'academics.material_published',
        studentIds,
        'student_only',
        'cours',
        {
          values: {
            titre: e.payload.title,
            type: e.payload.kind === 'exercise' ? 'exercice à rendre' : 'support de cours',
            matiere: subject?.name ?? 'cours',
            echeance: due,
          },
          sourceId: e.id,
        },
      );
    });

    on<{ studentId: string; title: string }>('academics.submission_reviewed', async (e, tx) => {
      await this.toStudents(
        tx,
        'academics.submission_reviewed',
        [e.payload.studentId],
        'student_only',
        'cours',
        { values: { titre: e.payload.title }, sourceId: e.id },
      );
    });

    on<{
      studentId: string;
      classId: string;
      subjectId: string | null;
      teachingUnitId: string | null;
      title: string;
    }>('grades.claim_submitted', async (e, tx) => {
      const p = e.payload;
      const [teacherIds, student, klass, subject, unit] = await Promise.all([
        this.repository.courseTeacherIds(p.classId, p.subjectId, p.teachingUnitId, tx),
        this.repository.student(p.studentId, tx),
        this.repository.className(p.classId, tx),
        this.repository.subjectName(p.subjectId, tx),
        this.repository.unitName(p.teachingUnitId, tx),
      ]);
      const teachers = (await this.repository.teachers(teacherIds, tx)).filter((t) => t.userId);
      let recipients: Recipient[];
      if (teachers.length > 0) {
        const users = await this.userEmails(
          tx,
          teachers.map((t) => t.userId),
        );
        recipients = teachers.map((t) => ({
          userId: t.userId,
          firstName: t.firstName,
          lastName: t.lastName,
          email: t.email ?? (t.userId ? users.get(t.userId) : null),
          phone: t.phone,
          link: '/enseignant/reclamations',
        }));
      } else {
        // Aucun enseignant rattaché : la direction des études est prévenue.
        const ids = await this.repository.usersWithPermission(
          e.institutionId,
          'grades.correction.request',
          tx,
        );
        recipients = (await this.repository.users(ids, tx)).map((u) => ({
          userId: u.id,
          firstName: u.firstName,
          lastName: u.lastName,
          email: u.email,
          phone: null,
          link: '/notes/reclamations',
        }));
      }
      if (recipients.length === 0) return;
      await this.communication.dispatch(tx, {
        eventKey: 'grades.claim_submitted',
        recipients,
        values: {
          etudiant: student ? `${student.firstName} ${student.lastName}` : '',
          evaluation: p.title,
          matiere: unit?.name ?? subject?.name ?? '',
          classe: klass?.name ?? '',
        },
        link: '/notes/reclamations',
        sourceId: e.id,
      });
    });

    on<{ studentId: string; title: string; decision: 'founded' | 'rejected' }>(
      'grades.claim_answered',
      async (e, tx) => {
        await this.toStudents(
          tx,
          'grades.claim_answered',
          [e.payload.studentId],
          'student_only',
          'notes',
          {
            values: {
              evaluation: e.payload.title,
              decision:
                e.payload.decision === 'founded'
                  ? 'fondée : la note corrigée attend l’approbation de la direction des études'
                  : 'jugée non fondée',
            },
            sourceId: e.id,
          },
        );
      },
    );

    on<{ studentId: string; documentName: string }>('documents.request_ready', async (e, tx) => {
      await this.toStudents(
        tx,
        'documents.request_ready',
        [e.payload.studentId],
        'student_only',
        'documents',
        {
          values: { document: e.payload.documentName },
          sourceId: e.id,
        },
      );
    });
  }

  private async timezone(tx: Tx, institutionId: string): Promise<string> {
    return (await this.repository.institution(institutionId, tx))?.timezone ?? DEFAULT_TIMEZONE;
  }

  private async userEmails(tx: Tx, ids: (string | null)[]): Promise<Map<string, string>> {
    const users = await this.repository.users(
      ids.filter((id): id is string => !!id),
      tx,
    );
    return new Map(users.map((u) => [u.id, u.email]));
  }

  private async toStudents(
    tx: Tx,
    eventKey: Parameters<CommunicationService['dispatch']>[1]['eventKey'],
    studentIds: string[],
    flag: GuardianFlag,
    section: PortalSection,
    extra: { values: Record<string, string | number>; sourceId: string },
  ): Promise<void> {
    if (studentIds.length === 0) return;
    await this.communication.dispatch(tx, {
      eventKey,
      recipients: await this.communication.studentRecipients(tx, studentIds, flag, section),
      values: extra.values,
      sourceId: extra.sourceId,
    });
  }
}

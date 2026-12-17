import { randomUUID } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  ENROLLMENT_TYPE_LABELS,
  REQUESTABLE_DOCUMENT_LABELS,
  isLinkedRequestKey,
  matchesLinkedRequest,
  type ClassDto,
  type RequestableDocumentKey,
  type CreateDocumentRequestInput,
  type DocumentRequestDto,
  type DocumentRequestListQuery,
  type GeneratedDocumentDto,
  type GeneratedDocumentListQuery,
  type IssueStudentDocumentInput,
  type PaginatedResult,
  type ReviewDocumentRequestInput,
  type StudentDetail,
  type StudentDocumentKey,
} from '@educore/validation';
import type { Prisma } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { ApiException } from '../../core/errors/api-exception';
import { longDate } from '../documents/document-generator';
import { DocumentsAudit, DocumentsPermissions as P } from '../documents/documents.permissions';
import { DocumentsService } from '../documents/documents.service';
import { DocumentRegistryService } from '../documents/registry.service';
import { StructureService } from '../academics/structure.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsService } from '../students/students.service';
import { StudentDocumentsEvents } from './student-documents.events';
import { StudentDocumentsRepository } from './student-documents.repository';
import { STUDENT_TEMPLATES, type StudentDocumentData } from './student-documents.templates';

/** Au-delà, la génération des cartes d'une classe est refusée (à découper par classe). */
export const MAX_CARD_BATCH = 200;

type RequestRow = NonNullable<Awaited<ReturnType<StudentDocumentsRepository['findRequest']>>>;

/**
 * Documents délivrés aux étudiants (module 08) : certificat de scolarité, attestation d'inscription, carte
 * d'étudiant (unitaire ou planche d'une classe), demandes validées par la scolarité. Chaque document est émis par
 * le moteur (numéro, empreinte, QR) ; la portée de lecture est celle des dossiers étudiants (module 07).
 */
@Injectable()
export class StudentDocumentsService implements OnModuleInit {
  constructor(
    private readonly documents: DocumentsService,
    private readonly registry: DocumentRegistryService,
    private readonly students: StudentsService,
    private readonly years: AcademicYearsService,
    private readonly structure: StructureService,
    private readonly repository: StudentDocumentsRepository,
    private readonly audit: AuditService,
    private readonly events: DomainEventsService,
  ) {}

  onModuleInit(): void {
    for (const template of STUDENT_TEMPLATES) this.documents.register(template as never);
  }

  // ─── Registre (lecture limitée à la portée) ──────────────────────────────────

  listDocuments(query: GeneratedDocumentListQuery): Promise<PaginatedResult<GeneratedDocumentDto>> {
    return this.restriction().then((r) => this.registry.list(query, r));
  }

  async getDocument(id: string): Promise<GeneratedDocumentDto> {
    return this.registry.get(id, await this.restriction());
  }

  async documentFile(id: string) {
    return this.registry.file(id, await this.restriction());
  }

  /** Dossiers visibles : `null` = tous les documents (y compris ceux sans étudiant, comme les lettres). */
  private restriction(): Promise<string[] | null> {
    return this.students.visibleIds();
  }

  // ─── Émission ────────────────────────────────────────────────────────────────

  /**
   * Inscription principale d'un étudiant dans l'année d'une classe : l'active, sinon celle, terminée, de cette classe
   * (année passée, promotion importée). Une autre classe que celle demandée signale un changement en cours d'année.
   */
  private classEnrollment(student: StudentDetail, klass: ClassDto) {
    const ofYear = student.enrollments.filter(
      (e) =>
        e.academicYearId === klass.academicYearId && e.status !== 'cancelled' && !e.isSecondary,
    );
    const enrollment =
      ofYear.find((e) => e.status === 'active') ?? ofYear.find((e) => e.classId === klass.id);
    return enrollment?.classId === klass.id ? enrollment : undefined;
  }

  /**
   * Données figées d'un document : inscription principale active de l'année en cours, ou inscription dans `klass`
   * et son année quand la classe est choisie (cartes).
   */
  async data(
    student: StudentDetail,
    purpose: string | null,
    withPhoto = false,
    klass: ClassDto | null = null,
  ): Promise<{ data: StudentDocumentData; validUntil: string }> {
    if (student.status !== 'active') {
      throw conflict(
        'STUDENT_NOT_ACTIVE',
        'Ce document n’est délivré qu’à un étudiant au statut « Actif ».',
      );
    }
    const year = klass
      ? await this.years.get(klass.academicYearId)
      : await this.years.resolveActive();
    const enrollment = klass
      ? this.classEnrollment(student, klass)
      : student.enrollments.find(
          (e) => e.academicYearId === year?.id && e.status === 'active' && !e.isSecondary,
        );
    if (!year || !enrollment) {
      throw conflict(
        'NOT_ENROLLED',
        klass
          ? `L’étudiant n’est pas inscrit dans la classe ${klass.name}.`
          : 'L’étudiant n’a pas d’inscription active pour l’année académique en cours.',
      );
    }
    const tz = 'Africa/Dakar';
    const isoDate = (d: Date | string) => (typeof d === 'string' ? d : toIsoDate(d));
    const validUntil = isoDate(year.endDate);
    const [birthYear, birthMonth, birthDay] = student.birthDate
      ? student.birthDate.slice(0, 10).split('-')
      : [null, null, null];
    const photo =
      withPhoto && student.hasPhoto
        ? await this.students.photo(student.id).catch(() => null)
        : null;
    return {
      validUntil,
      data: {
        student: {
          lastName: student.lastName.toUpperCase(),
          firstName: student.firstName,
          fullName: `${student.lastName.toUpperCase()} ${student.firstName}`,
          matricule: student.matricule,
          birthDate: student.birthDate ? longDate(student.birthDate, tz) : null,
          birthDay: birthDay ?? null,
          birthMonth: birthMonth ?? null,
          birthYear: birthYear ?? null,
          birthPlace: student.birthPlace,
          nationality: student.nationality,
          civility:
            student.sex === 'F' ? 'Madame' : student.sex === 'M' ? 'Monsieur' : 'Madame, Monsieur',
          born: student.sex === 'F' ? 'née' : student.sex === 'M' ? 'né' : 'né(e)',
        },
        enrollment: {
          academicYear: enrollment.academicYearName,
          yearStart: isoDate(year.startDate).slice(0, 4),
          yearEnd: validUntil.slice(0, 4),
          program: enrollment.programName,
          level: enrollment.levelName,
          className: enrollment.className,
          campus: enrollment.campusName,
          enrolledOn: longDate(enrollment.enrolledOn, tz),
          type: ENROLLMENT_TYPE_LABELS[enrollment.type],
        },
        purpose,
        validUntil: longDate(validUntil, tz),
        photoDataUri: photo
          ? `data:${photo.mimeType};base64,${photo.buffer.toString('base64')}`
          : null,
      },
    };
  }

  /** Émet un document pour un étudiant visible (404 sinon) ; `classId` : carte au titre de cette classe. */
  async issue(
    studentId: string,
    input: IssueStudentDocumentInput,
    batchId: string | null = null,
    classId: string | null = null,
  ): Promise<GeneratedDocumentDto> {
    const student = await this.students.get(studentId);
    const klass = classId ? await this.structure.getClass(classId) : null;
    const card = input.templateKey === 'students.card';
    const { data, validUntil } = await this.data(student, input.purpose ?? null, card, klass);
    const issued = await this.documents.issue({
      template: input.templateKey,
      data,
      fileName: `${input.templateKey.split('.')[1]}-${student.matricule}.pdf`,
      studentId: student.id,
      holderName: data.student.fullName,
      validUntil,
      batchId,
    });
    return this.registry.get(issued.id, null);
  }

  /**
   * Cartes d'une classe : une carte émise (et vérifiable) par étudiant actif de la classe, puis un seul PDF A6 à
   * imprimer en recto verso (une carte = deux pages), D-99. L'année est celle de la classe, même passée ; un étudiant
   * passé dans une autre classe la même année a sa carte dans cette autre classe.
   */
  async classCards(classId: string): Promise<{ buffer: Buffer; fileName: string; count: number }> {
    const klass = await this.structure.getClass(classId);
    const rows = await this.students
      .exportRows(
        { classId, academicYearId: klass.academicYearId, status: 'active', page: 1, pageSize: 100 },
        MAX_CARD_BATCH,
      )
      .catch((error: unknown) => {
        if (error instanceof ApiException && error.code === 'EXPORT_TOO_LARGE') {
          throw new ApiException(
            400,
            'BATCH_TOO_LARGE',
            `Les cartes se génèrent par lots de ${MAX_CARD_BATCH} au plus : cette classe en compte davantage.`,
          );
        }
        throw error;
      });
    if (rows.length === 0) {
      throw conflict('EMPTY_CLASS', 'Aucun étudiant actif dans cette classe.');
    }
    const batchId = randomUUID();
    const cards: Parameters<DocumentsService['printSheet']>[1] = [];
    for (const row of rows) {
      const student = await this.students.get(row.id);
      if (!this.classEnrollment(student, klass)) continue;
      const { data, validUntil } = await this.data(student, null, true, klass);
      const issued = await this.documents.issue({
        template: 'students.card',
        data,
        fileName: `carte-${student.matricule}.pdf`,
        studentId: student.id,
        holderName: data.student.fullName,
        validUntil,
        batchId,
      });
      cards.push({
        data: data as unknown as Record<string, unknown>,
        number: issued.number,
        url: issued.verificationUrl,
      });
    }
    if (cards.length === 0) {
      throw conflict('EMPTY_CLASS', 'Aucun étudiant actif dans cette classe.');
    }
    await this.audit.log({
      action: DocumentsAudit.cardsIssued,
      entity: 'card',
      entityId: batchId,
      after: { classId, className: klass.name, count: cards.length },
    });
    const fileName = `cartes-${klass.code}.pdf`;
    const sheet = await this.documents.printSheet('students.card', cards, fileName);
    return { buffer: sheet.buffer, fileName, count: cards.length };
  }

  // ─── Demandes ────────────────────────────────────────────────────────────────

  async createRequest(input: CreateDocumentRequestInput): Promise<DocumentRequestDto> {
    const student = await this.students.get(input.studentId);
    if (await this.repository.findPending(student.id, input.templateKey)) {
      throw conflict(
        'REQUEST_PENDING',
        `Une demande de ${REQUESTABLE_DOCUMENT_LABELS[input.templateKey].toLowerCase()} est déjà en attente pour cet étudiant.`,
      );
    }
    const row = await this.repository.createRequest({
      institutionId: currentInstitutionId(),
      studentId: student.id,
      templateKey: input.templateKey,
      purpose: input.purpose ?? null,
      copies: input.copies,
      requestedById: currentUserId(),
    });
    await this.audit.log({
      action: DocumentsAudit.requestCreated,
      entity: 'request',
      entityId: row.id,
      after: { studentId: student.id, templateKey: input.templateKey },
    });
    return (await this.requestDtos([row]))[0]!;
  }

  async listRequests(
    query: DocumentRequestListQuery,
  ): Promise<PaginatedResult<DocumentRequestDto>> {
    const restriction = await this.restriction();
    const and: Prisma.DocumentRequestWhereInput[] = [];
    if (restriction) and.push({ studentId: { in: restriction } });
    if (query.status) and.push({ status: query.status });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.q) {
      const q = query.q.trim();
      and.push({
        student: {
          OR: [
            { lastName: { contains: q, mode: 'insensitive' } },
            { firstName: { contains: q, mode: 'insensitive' } },
            { matricule: { contains: q, mode: 'insensitive' } },
          ],
        },
      });
    }
    const [rows, total] = await this.repository.listRequests(
      { AND: and },
      orderByFrom(query.sort, ['createdAt', 'status'], [{ createdAt: 'desc' }]),
      skipTake(query),
    );
    return paginated(await this.requestDtos(rows), total, query);
  }

  private async visibleRequest(id: string): Promise<RequestRow> {
    const row = await this.repository.findRequest(id);
    const restriction = await this.restriction();
    if (!row || (restriction && !restriction.includes(row.studentId))) {
      throw notFound('Demande introuvable.');
    }
    return row;
  }

  /** Validation (génère le document) ou refus motivé, par un agent habilité. */
  async review(id: string, input: ReviewDocumentRequestInput): Promise<DocumentRequestDto> {
    const row = await this.visibleRequest(id);
    const userId = currentUserId();
    const key = row.templateKey as RequestableDocumentKey;
    // Relevé ou attestation : on remet un document déjà émis depuis les délibérations, de cet étudiant.
    let linkedId: string | null = null;
    if (input.decision === 'approve' && isLinkedRequestKey(key)) {
      if (!input.documentId) {
        throw new ApiException(400, 'VALIDATION_ERROR', 'Choisissez le document à remettre.', [
          { path: 'documentId', message: 'Choisissez le document à remettre.' },
        ]);
      }
      const doc = await this.registry.row(input.documentId, [row.studentId]);
      if (doc.revokedAt || !matchesLinkedRequest(key, doc.templateKey)) {
        throw conflict(
          'DOCUMENT_MISMATCH',
          `Ce document n’est pas un(e) ${REQUESTABLE_DOCUMENT_LABELS[key].toLowerCase()} valide de l’étudiant.`,
        );
      }
      linkedId = doc.id;
    }
    const closed = await this.repository.closeRequest(id, {
      status: input.decision === 'approve' ? 'approved' : 'rejected',
      reviewedById: userId,
      reviewedAt: new Date(),
      reviewNote: input.note ?? null,
    });
    if (!closed) throw conflict('REQUEST_CLOSED', 'Cette demande a déjà été traitée.');
    if (input.decision === 'approve') {
      try {
        const documentId =
          linkedId ??
          (
            await this.issue(row.studentId, {
              templateKey: key as StudentDocumentKey,
              purpose: row.purpose,
            })
          ).id;
        await this.repository.setDocument(id, documentId);
      } catch (error) {
        await this.repository.reopen(id);
        throw error;
      }
      const templateKey = key;
      await this.repository.tx((tx) =>
        this.events.publish(tx, StudentDocumentsEvents.requestReady, {
          requestId: id,
          studentId: row.studentId,
          templateKey,
          documentName: REQUESTABLE_DOCUMENT_LABELS[templateKey] ?? templateKey,
        }),
      );
    }
    await this.audit.log({
      action:
        input.decision === 'approve'
          ? DocumentsAudit.requestApproved
          : DocumentsAudit.requestRejected,
      entity: 'request',
      entityId: id,
      after: { decision: input.decision, note: input.note ?? null },
    });
    return (await this.requestDtos([(await this.repository.findRequest(id))!]))[0]!;
  }

  /** Annulation d'une demande en attente : par son auteur, ou par un agent habilité. */
  async cancel(id: string): Promise<DocumentRequestDto> {
    const row = await this.visibleRequest(id);
    const ctx = currentContext();
    if (row.requestedById !== ctx.userId && !ctx.permissions?.has(P.approveRequest)) {
      throw new ApiException(
        403,
        'FORBIDDEN',
        'Seul l’auteur de la demande ou la scolarité peut l’annuler.',
      );
    }
    const closed = await this.repository.closeRequest(id, {
      status: 'cancelled',
      reviewedById: ctx.userId ?? null,
      reviewedAt: new Date(),
    });
    if (!closed) throw conflict('REQUEST_CLOSED', 'Cette demande a déjà été traitée.');
    await this.audit.log({
      action: DocumentsAudit.requestCancelled,
      entity: 'request',
      entityId: id,
    });
    return (await this.requestDtos([(await this.repository.findRequest(id))!]))[0]!;
  }

  private async requestDtos(rows: RequestRow[]): Promise<DocumentRequestDto[]> {
    const users = new Map(
      (await this.repository.userNames(rows.flatMap((r) => [r.requestedById, r.reviewedById]))).map(
        (u) => [u.id, `${u.firstName} ${u.lastName}`],
      ),
    );
    return rows.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      studentName: `${r.student.lastName.toUpperCase()} ${r.student.firstName}`,
      matricule: r.student.matricule,
      templateKey: r.templateKey as RequestableDocumentKey,
      purpose: r.purpose,
      copies: r.copies,
      status: r.status,
      requestedById: r.requestedById,
      requestedByName: r.requestedById ? (users.get(r.requestedById) ?? null) : null,
      reviewedByName: r.reviewedById ? (users.get(r.reviewedById) ?? null) : null,
      reviewedAt: r.reviewedAt?.toISOString() ?? null,
      reviewNote: r.reviewNote,
      documentId: r.documentId,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}

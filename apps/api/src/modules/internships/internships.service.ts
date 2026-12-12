import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import {
  type InternshipAttendanceDto,
  type InternshipAttendanceInput,
  type InternshipDefenseInput,
  type InternshipDto,
  type InternshipEvaluationInput,
  type InternshipInput,
  type InternshipListQuery,
  type InternshipStatus,
  type InternshipStatusInput,
  type InternshipValidateInput,
  type PaginatedResult,
  type PartnerDto,
  type PartnerInput,
  type PartnerKind,
  type PartnerListQuery,
  type SupervisorDto,
  type SupervisorInput,
} from '@educore/validation';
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
  todayIso,
} from '../../core/common';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { StudentsService } from '../students/students.service';
import { TeachersAccess } from '../teachers/teachers.access';
import { TeachersService } from '../teachers/teachers.service';
import { InternshipsAudit as A, InternshipsPermissions as P } from './internships.permissions';
import { InternshipsRepository, type InternshipRow } from './internships.repository';

const num = (v: Prisma.Decimal | null | undefined) => (v == null ? null : Number(v));
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Qui voit quels stages : tout (droit complet) ou ses stages (tuteur, encadreur, étudiant). */
type Scope = { all: true } | { all: false; where: Prisma.InternshipWhereInput };

/**
 * Stages et entreprises (module 21, PRD module 10) : partenaires et conventions, encadreurs, stages (dates, lieu,
 * encadreur, tuteur, objectifs, statut), présences, rapport, évaluations, soutenance et validation avec note finale.
 * L'encadreur (compte externe) ne voit que ses stagiaires ; l'étudiant, ses stages.
 */
@Injectable()
export class InternshipsService {
  constructor(
    private readonly repository: InternshipsRepository,
    private readonly students: StudentsService,
    private readonly teachers: TeachersService,
    private readonly access: TeachersAccess,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  // ─── Droits ───

  private has(permission: string): boolean {
    return currentContext().permissions?.has(permission) ?? false;
  }

  /** Droit complet de gestion des stages (responsable des stages, direction). */
  async canManage(): Promise<boolean> {
    return this.has(P.manage) && (await this.access.hasFull(P.manage));
  }

  async scope(): Promise<Scope> {
    if ((await this.access.hasFull(P.read)) || (await this.canManage())) return { all: true };
    const userId = currentUserId();
    if (!userId) return { all: false, where: { id: { in: [] } } };
    const [teacherId, supervisorIds, studentIds] = await Promise.all([
      this.access.ownTeacherId(userId),
      this.repository.supervisorIdsOfUser(userId),
      this.students.ownStudentIds(userId),
    ]);
    const or: Prisma.InternshipWhereInput[] = [];
    if (teacherId) or.push({ tutorId: teacherId });
    if (supervisorIds.length) or.push({ supervisorId: { in: supervisorIds } });
    if (studentIds.length) or.push({ studentId: { in: studentIds } });
    return { all: false, where: or.length ? { OR: or } : { id: { in: [] } } };
  }

  /** Stage visible par le lecteur, sinon 404 (jamais 403 : on ne révèle pas son existence). */
  async visible(id: string): Promise<InternshipRow> {
    const scope = await this.scope();
    const row = await this.repository.internship(id, scope.all ? {} : scope.where);
    if (!row) throw notFound('Stage introuvable.');
    return row;
  }

  private async roles(row: InternshipRow) {
    const userId = currentUserId();
    const manage = await this.canManage();
    const [teacherId, studentIds] = await Promise.all([
      userId ? this.access.ownTeacherId(userId) : null,
      userId ? this.students.ownStudentIds(userId) : Promise.resolve<string[]>([]),
    ]);
    return {
      manage,
      supervisor: !!userId && row.supervisor?.userId === userId,
      tutor: !!teacherId && row.tutorId === teacherId,
      student: studentIds.includes(row.studentId),
    };
  }

  private forbidden(message: string): ApiException {
    return new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', message);
  }

  // ─── Partenaires ───

  private partnerDto(
    row: Awaited<ReturnType<InternshipsRepository['partner']>> & object,
  ): PartnerDto {
    const today = todayIso();
    const start = row.agreementStart ? toIsoDate(row.agreementStart) : null;
    const end = row.agreementEnd ? toIsoDate(row.agreementEnd) : null;
    return {
      id: row.id,
      name: row.name,
      kind: row.kind as PartnerKind,
      sector: row.sector,
      address: row.address,
      city: row.city,
      contactName: row.contactName,
      contactPhone: row.contactPhone,
      contactEmail: row.contactEmail,
      agreementStart: start,
      agreementEnd: end,
      agreementStatus:
        !start && !end
          ? 'none'
          : (end && end < today) || (start && start > today)
            ? 'expired'
            : 'active',
      hasAgreementFile: !!row.agreementFileId,
      notes: row.notes,
      supervisors: row._count.supervisors,
      careUnits: row._count.careUnits,
      internships: row._count.internships,
    };
  }

  async partners(query: PartnerListQuery): Promise<PaginatedResult<PartnerDto>> {
    const and: Prisma.PartnerOrganizationWhereInput[] = [];
    if (query.kind) and.push({ kind: query.kind });
    if (query.q) {
      and.push({
        OR: [
          { name: { contains: query.q, mode: 'insensitive' } },
          { city: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    const [rows, total] = await this.repository.partners({ AND: and }, skipTake(query));
    return paginated(
      rows.map((r) => this.partnerDto(r)),
      total,
      query,
    );
  }

  async partner(id: string): Promise<PartnerDto> {
    const row = await this.repository.partner(id);
    if (!row) throw notFound('Partenaire introuvable.');
    return this.partnerDto(row);
  }

  private partnerData(input: PartnerInput) {
    return {
      name: input.name,
      kind: input.kind,
      sector: input.sector ?? null,
      address: input.address ?? null,
      city: input.city ?? null,
      contactName: input.contactName ?? null,
      contactPhone: input.contactPhone ?? null,
      contactEmail: input.contactEmail ?? null,
      agreementStart: input.agreementStart ? fromIsoDate(input.agreementStart) : null,
      agreementEnd: input.agreementEnd ? fromIsoDate(input.agreementEnd) : null,
      notes: input.notes ?? null,
    };
  }

  private saveAgreement(upload: UploadedImage | undefined) {
    return upload
      ? this.storage.saveDocument(upload, {
          purpose: 'partner_agreement',
          formats: ['pdf', 'jpeg', 'png'],
          maxBytes: 10 * 1024 * 1024,
        })
      : null;
  }

  async createPartner(input: PartnerInput, upload?: UploadedImage): Promise<PartnerDto> {
    const file = await this.saveAgreement(upload);
    const row = await this.repository.createPartner({
      institutionId: currentInstitutionId(),
      ...this.partnerData(input),
      agreementFileId: file?.id ?? null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.partnerSaved,
      entity: 'partner_organization',
      entityId: row.id,
      after: input,
    });
    return this.partner(row.id);
  }

  async updatePartner(
    id: string,
    input: PartnerInput,
    upload?: UploadedImage,
  ): Promise<PartnerDto> {
    const before = await this.partner(id);
    const file = await this.saveAgreement(upload);
    await this.repository.updatePartner(id, {
      ...this.partnerData(input),
      ...(file ? { agreementFileId: file.id } : {}),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.partnerSaved,
      entity: 'partner_organization',
      entityId: id,
      before,
      after: input,
    });
    return this.partner(id);
  }

  async removePartner(id: string): Promise<void> {
    await this.partner(id);
    if ((await this.repository.activeInternshipsAt(id)) > 0) {
      throw conflict('PARTNER_IN_USE', 'Ce partenaire accueille des stages prévus ou en cours.');
    }
    await this.repository.updatePartner(id, {
      deletedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.partnerRemoved,
      entity: 'partner_organization',
      entityId: id,
    });
  }

  async agreementFile(id: string): Promise<StoredFileContent> {
    const row = await this.repository.partner(id);
    if (!row?.agreementFileId) throw notFound('Aucune convention jointe.');
    const file = await this.storage.read(row.agreementFileId);
    if (!file) throw notFound('Fichier introuvable.');
    return file;
  }

  // ─── Encadreurs ───

  private supervisorDto(
    row: NonNullable<Awaited<ReturnType<InternshipsRepository['supervisor']>>>,
  ): SupervisorDto {
    return {
      id: row.id,
      organizationId: row.organizationId,
      organizationName: row.organization.name,
      firstName: row.firstName,
      lastName: row.lastName,
      title: row.title,
      email: row.email,
      phone: row.phone,
      hasAccount: !!row.userId,
    };
  }

  async supervisors(organizationId?: string): Promise<SupervisorDto[]> {
    const rows = await this.repository.supervisors(organizationId ? { organizationId } : {});
    return rows.map((r) => this.supervisorDto(r));
  }

  async createSupervisor(input: SupervisorInput): Promise<SupervisorDto> {
    await this.partner(input.organizationId);
    const row = await this.repository.createSupervisor({
      institutionId: currentInstitutionId(),
      organizationId: input.organizationId,
      firstName: input.firstName,
      lastName: input.lastName,
      title: input.title ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
    });
    await this.audit.log({
      action: A.supervisorSaved,
      entity: 'internship_supervisor',
      entityId: row.id,
      after: input,
    });
    return this.supervisorDto(row);
  }

  async updateSupervisor(id: string, input: SupervisorInput): Promise<SupervisorDto> {
    const before = await this.repository.supervisor(id);
    if (!before) throw notFound('Encadreur introuvable.');
    await this.partner(input.organizationId);
    const row = await this.repository.updateSupervisor(id, {
      organizationId: input.organizationId,
      firstName: input.firstName,
      lastName: input.lastName,
      title: input.title ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
    });
    await this.audit.log({
      action: A.supervisorSaved,
      entity: 'internship_supervisor',
      entityId: id,
      before,
      after: input,
    });
    return this.supervisorDto(row);
  }

  /** Rattache le compte EDUCORE de l'encadreur (espace encadreur) : le compte doit appartenir à l'établissement. */
  async linkSupervisorAccount(id: string, userId: string | null): Promise<SupervisorDto> {
    const before = await this.repository.supervisor(id);
    if (!before) throw notFound('Encadreur introuvable.');
    const row = await this.repository.updateSupervisor(id, { userId }).catch((error: unknown) => {
      if ((error as { code?: string }).code === 'P2003') throw notFound('Compte introuvable.');
      throw error;
    });
    await this.audit.log({
      action: A.supervisorSaved,
      entity: 'internship_supervisor',
      entityId: id,
      before: { userId: before.userId },
      after: { userId },
    });
    return this.supervisorDto(row);
  }

  async removeSupervisor(id: string): Promise<void> {
    const row = await this.repository.supervisor(id);
    if (!row) throw notFound('Encadreur introuvable.');
    await this.repository.updateSupervisor(id, { deletedAt: new Date() });
    await this.audit.log({
      action: A.supervisorRemoved,
      entity: 'internship_supervisor',
      entityId: id,
    });
  }

  // ─── Stages ───

  async dto(row: InternshipRow): Promise<InternshipDto> {
    const r = await this.roles(row);
    const scores = [row.supervisorScore, row.tutorScore, row.defenseScore]
      .map(num)
      .filter((v): v is number => v !== null);
    const open = row.status !== 'validated' && row.status !== 'cancelled';
    return {
      id: row.id,
      student: {
        id: row.student.id,
        matricule: row.student.matricule,
        firstName: row.student.firstName,
        lastName: row.student.lastName,
      },
      className: row.student.enrollments[0]?.academicClass?.name ?? null,
      organization: {
        id: row.organization.id,
        name: row.organization.name,
        kind: row.organization.kind as PartnerKind,
      },
      careUnit: row.careUnit,
      supervisor: row.supervisor
        ? { id: row.supervisor.id, name: `${row.supervisor.firstName} ${row.supervisor.lastName}` }
        : null,
      tutor: row.tutor
        ? {
            id: row.tutor.id,
            name: [row.tutor.title, row.tutor.firstName, row.tutor.lastName]
              .filter(Boolean)
              .join(' '),
          }
        : null,
      title: row.title,
      objectives: row.objectives,
      startDate: toIsoDate(row.startDate),
      endDate: toIsoDate(row.endDate),
      status: row.status as InternshipStatus,
      rotationPlanId: row.rotationPlanId,
      rotationPeriod: row.rotationPeriod,
      hasReport: !!row.reportFileId,
      reportSubmittedAt: row.reportSubmittedAt?.toISOString() ?? null,
      supervisorScore: num(row.supervisorScore),
      supervisorComment: row.supervisorComment,
      tutorScore: num(row.tutorScore),
      tutorComment: row.tutorComment,
      defenseAt: row.defenseAt?.toISOString() ?? null,
      defenseRoom: row.defenseRoom,
      defenseJury: row.defenseJury,
      defenseScore: num(row.defenseScore),
      finalScore: num(row.finalScore),
      proposedScore: scores.length
        ? round2(scores.reduce((a, b) => a + b, 0) / scores.length)
        : null,
      cancelReason: row.cancelReason,
      can: {
        manage: r.manage,
        evaluateAsSupervisor: open && (r.manage || r.supervisor),
        evaluateAsTutor: open && (r.manage || (r.tutor && this.has(P.evaluate))),
        declare: r.student && (row.status === 'ongoing' || row.status === 'planned'),
      },
    };
  }

  async list(query: InternshipListQuery): Promise<PaginatedResult<InternshipDto>> {
    const scope = await this.scope();
    const and: Prisma.InternshipWhereInput[] = scope.all ? [] : [scope.where];
    if (query.status) and.push({ status: query.status });
    if (query.organizationId) and.push({ organizationId: query.organizationId });
    if (query.careUnitId) and.push({ careUnitId: query.careUnitId });
    if (query.studentId) and.push({ studentId: query.studentId });
    if (query.classId) {
      and.push({
        student: { enrollments: { some: { classId: query.classId, status: 'active' } } },
      });
    }
    if (query.on) {
      const on = fromIsoDate(query.on);
      and.push({ startDate: { lte: on }, endDate: { gte: on } });
    }
    if (query.q) {
      and.push({
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { student: { lastName: { contains: query.q, mode: 'insensitive' } } },
          { student: { firstName: { contains: query.q, mode: 'insensitive' } } },
          { student: { matricule: { contains: query.q, mode: 'insensitive' } } },
          { organization: { name: { contains: query.q, mode: 'insensitive' } } },
        ],
      });
    }
    const [rows, total] = await this.repository.internships({ AND: and }, skipTake(query));
    return paginated(await Promise.all(rows.map((r) => this.dto(r))), total, query);
  }

  async get(id: string): Promise<InternshipDto> {
    return this.dto(await this.visible(id));
  }

  /** Vérifie que les références existent dans l'établissement (les clés étrangères ignorent la RLS). */
  private async checkRefs(input: InternshipInput): Promise<void> {
    await this.students.assertVisible(input.studentId);
    await this.partner(input.organizationId);
    if (input.supervisorId) {
      const s = await this.repository.supervisor(input.supervisorId);
      if (!s) throw notFound('Encadreur introuvable.');
      if (s.organizationId !== input.organizationId) {
        throw conflict('SUPERVISOR_ELSEWHERE', 'Cet encadreur appartient à un autre partenaire.');
      }
    }
    if (input.tutorId) await this.teachers.get(input.tutorId);
  }

  /** Capacité d'accueil du service sur la période (extension santé) : refus si elle est dépassée. */
  async assertCapacity(
    careUnitId: string,
    capacity: number,
    start: Date,
    end: Date,
    excludeId?: string,
  ): Promise<void> {
    const load = await this.repository.unitLoad(careUnitId, start, end, excludeId);
    if (load + 1 > capacity) {
      throw conflict(
        'UNIT_FULL',
        `Ce service accueille déjà ${load} stagiaire(s) sur cette période (capacité : ${capacity}).`,
        { load, capacity },
      );
    }
  }

  /** Contrat utilisé par l'extension santé pour contrôler un service (et son partenaire). */
  private careUnitCheck?: (careUnitId: string, organizationId: string) => Promise<number>;
  registerCareUnitCheck(fn: (careUnitId: string, organizationId: string) => Promise<number>) {
    this.careUnitCheck = fn;
  }

  async create(input: InternshipInput, extra: Partial<Prisma.InternshipUncheckedCreateInput> = {}) {
    await this.checkRefs(input);
    const start = fromIsoDate(input.startDate);
    const end = fromIsoDate(input.endDate);
    if (input.careUnitId) {
      if (!this.careUnitCheck) throw notFound('Service introuvable.');
      const capacity = await this.careUnitCheck(input.careUnitId, input.organizationId);
      await this.assertCapacity(input.careUnitId, capacity, start, end);
    }
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createInternship(tx, {
        institutionId: currentInstitutionId(),
        studentId: input.studentId,
        organizationId: input.organizationId,
        careUnitId: input.careUnitId ?? null,
        supervisorId: input.supervisorId ?? null,
        tutorId: input.tutorId ?? null,
        title: input.title,
        objectives: input.objectives ?? null,
        startDate: start,
        endDate: end,
        status: 'planned',
        createdById: currentUserId(),
        ...extra,
      });
      await this.audit.log(
        { action: A.created, entity: 'internship', entityId: created.id, after: input },
        tx,
      );
      return created;
    });
    return this.dto(row);
  }

  async update(id: string, input: InternshipInput): Promise<InternshipDto> {
    const before = await this.visible(id);
    if (before.status === 'validated' || before.status === 'cancelled') {
      throw conflict('INTERNSHIP_CLOSED', 'Un stage validé ou annulé ne se modifie plus.');
    }
    await this.checkRefs(input);
    const start = fromIsoDate(input.startDate);
    const end = fromIsoDate(input.endDate);
    if (input.careUnitId) {
      if (!this.careUnitCheck) throw notFound('Service introuvable.');
      const capacity = await this.careUnitCheck(input.careUnitId, input.organizationId);
      await this.assertCapacity(input.careUnitId, capacity, start, end, id);
    }
    const row = await this.repository.tx(async (tx) => {
      const updated = await this.repository.updateInternship(tx, id, {
        studentId: input.studentId,
        organizationId: input.organizationId,
        careUnitId: input.careUnitId ?? null,
        supervisorId: input.supervisorId ?? null,
        tutorId: input.tutorId ?? null,
        title: input.title,
        objectives: input.objectives ?? null,
        startDate: start,
        endDate: end,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.updated,
          entity: 'internship',
          entityId: id,
          before: { ...before, student: undefined },
          after: input,
        },
        tx,
      );
      return updated;
    });
    return this.dto(row);
  }

  async setStatus(id: string, input: InternshipStatusInput): Promise<InternshipDto> {
    const row = await this.visible(id);
    const allowed: Record<string, InternshipStatus[]> = {
      planned: ['ongoing', 'cancelled'],
      ongoing: ['completed', 'cancelled'],
      completed: ['ongoing'],
    };
    if (!allowed[row.status]?.includes(input.status)) {
      throw conflict('INVALID_STATUS', 'Ce changement d’état n’est pas possible pour ce stage.');
    }
    const updated = await this.repository.tx(async (tx) => {
      const u = await this.repository.updateInternship(tx, id, {
        status: input.status,
        cancelReason: input.status === 'cancelled' ? input.reason : null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.statusChanged,
          entity: 'internship',
          entityId: id,
          before: { status: row.status },
          after: { status: input.status, reason: input.reason ?? null },
        },
        tx,
      );
      return u;
    });
    return this.dto(updated);
  }

  /** Évaluation par l'encadreur (son stagiaire) ou par le tuteur enseignant. */
  async evaluate(
    id: string,
    as: 'supervisor' | 'tutor',
    input: InternshipEvaluationInput,
  ): Promise<InternshipDto> {
    const row = await this.visible(id);
    const dto = await this.dto(row);
    const allowed = as === 'supervisor' ? dto.can.evaluateAsSupervisor : dto.can.evaluateAsTutor;
    if (!allowed) throw this.forbidden('Vous ne pouvez pas évaluer ce stage.');
    const data =
      as === 'supervisor'
        ? {
            supervisorScore: input.score,
            supervisorComment: input.comment ?? null,
            supervisorEvaluatedAt: new Date(),
          }
        : {
            tutorScore: input.score,
            tutorComment: input.comment ?? null,
            tutorEvaluatedAt: new Date(),
          };
    const updated = await this.repository.tx(async (tx) => {
      const u = await this.repository.updateInternship(tx, id, {
        ...data,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.evaluated,
          entity: 'internship',
          entityId: id,
          before:
            as === 'supervisor'
              ? { score: num(row.supervisorScore), comment: row.supervisorComment }
              : { score: num(row.tutorScore), comment: row.tutorComment },
          after: { as, ...input },
        },
        tx,
      );
      return u;
    });
    return this.dto(updated);
  }

  async setDefense(id: string, input: InternshipDefenseInput): Promise<InternshipDto> {
    const row = await this.visible(id);
    if (row.status === 'validated' || row.status === 'cancelled') {
      throw conflict('INTERNSHIP_CLOSED', 'Un stage validé ou annulé ne se modifie plus.');
    }
    const updated = await this.repository.tx(async (tx) => {
      const u = await this.repository.updateInternship(tx, id, {
        defenseAt: new Date(input.defenseAt),
        defenseRoom: input.defenseRoom ?? null,
        defenseJury: input.defenseJury ?? null,
        defenseScore: input.defenseScore ?? null,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        { action: A.defense, entity: 'internship', entityId: id, after: input },
        tx,
      );
      return u;
    });
    return this.dto(updated);
  }

  /** Validation : stage terminé, note finale arrêtée par le responsable ; ensuite le stage ne change plus. */
  async validate(id: string, input: InternshipValidateInput): Promise<InternshipDto> {
    const row = await this.visible(id);
    if (row.status !== 'completed') {
      throw conflict('INVALID_STATUS', 'Seul un stage terminé se valide.');
    }
    const updated = await this.repository.tx(async (tx) => {
      const u = await this.repository.updateInternship(tx, id, {
        status: 'validated',
        finalScore: input.finalScore,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.validated,
          entity: 'internship',
          entityId: id,
          after: { finalScore: input.finalScore },
        },
        tx,
      );
      return u;
    });
    return this.dto(updated);
  }

  /** Rapport de stage déposé par l'étudiant (ou par le responsable). */
  async submitReport(id: string, upload: UploadedImage | undefined): Promise<InternshipDto> {
    const row = await this.visible(id);
    const r = await this.roles(row);
    if (!r.manage && !r.student) throw this.forbidden('Seul l’étudiant dépose son rapport.');
    if (row.status === 'validated' || row.status === 'cancelled') {
      throw conflict('INTERNSHIP_CLOSED', 'Un stage validé ou annulé ne se modifie plus.');
    }
    const file = await this.storage.saveDocument(upload, {
      purpose: 'internship_report',
      formats: ['pdf', 'docx'],
      maxBytes: 20 * 1024 * 1024,
    });
    const updated = await this.repository.tx(async (tx) => {
      const u = await this.repository.updateInternship(tx, id, {
        reportFileId: file.id,
        reportSubmittedAt: new Date(),
      });
      await this.audit.log({ action: A.report, entity: 'internship', entityId: id }, tx);
      return u;
    });
    return this.dto(updated);
  }

  async report(id: string): Promise<StoredFileContent> {
    const row = await this.visible(id);
    if (!row.reportFileId) throw notFound('Aucun rapport déposé.');
    const file = await this.storage.read(row.reportFileId);
    if (!file) throw notFound('Fichier introuvable.');
    return file;
  }

  // ─── Présences ───

  async attendances(id: string): Promise<InternshipAttendanceDto[]> {
    await this.visible(id);
    const rows = await this.repository.attendances(id);
    return rows.map((a) => ({
      date: toIsoDate(a.date),
      status: a.status as InternshipAttendanceDto['status'],
      comment: a.comment,
    }));
  }

  /** Présence du jour : encadreur du stagiaire ou responsable des stages, dans les dates du stage. */
  async recordAttendance(
    id: string,
    input: InternshipAttendanceInput,
  ): Promise<InternshipAttendanceDto[]> {
    const row = await this.visible(id);
    const r = await this.roles(row);
    if (!r.manage && !r.supervisor) throw this.forbidden('Seul l’encadreur note les présences.');
    const date = fromIsoDate(input.date);
    if (date < row.startDate || date > row.endDate) {
      throw conflict('OUT_OF_RANGE', 'Cette date est en dehors du stage.');
    }
    await this.repository.tx(async (tx) => {
      await this.repository.upsertAttendance(tx, id, date, {
        institutionId: currentInstitutionId(),
        status: input.status,
        comment: input.comment ?? null,
        recordedById: currentUserId(),
      });
      await this.audit.log(
        { action: A.attendance, entity: 'internship', entityId: id, after: input },
        tx,
      );
    });
    return this.attendances(id);
  }

  // ─── Contrat pour l'extension santé ───

  rotationInternships(rotationPlanId: string) {
    return this.repository.rotationInternships(rotationPlanId);
  }

  unitLoad(careUnitId: string, start: Date, end: Date) {
    return this.repository.unitLoad(careUnitId, start, end);
  }

  /** Retire (suppression logique) des stages de rotation encore prévus, sans évaluation ni présence. */
  async removePlanned(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.repository.tx(async (tx) => {
      await this.repository.softDelete(tx, ids, currentUserId());
      await this.audit.log(
        { action: A.statusChanged, entity: 'internship', entityId: null, after: { removed: ids } },
        tx,
      );
    });
  }

  /** Stage visible et rôles du lecteur. */
  async accessOf(id: string) {
    const row = await this.visible(id);
    return { row, roles: await this.roles(row) };
  }
}

import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Prisma, StudentStatus, TenantTransactionClient } from '@educore/database';
import {
  ENROLLMENT_TYPE_LABELS,
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_TRANSITIONS,
  type AdmissionAcceptedPayload,
  type ChangeStudentStatusInput,
  type CreateStudentInput,
  type DuplicateCandidate,
  type DuplicateQuery,
  type GuardianLinkInput,
  type GuardianOption,
  type OpenStudentAccountInput,
  type OpenStudentAccountsInput,
  type OpenStudentAccountsResult,
  type StudentAccountsPreview,
  emailSchema,
  type ReviewStudentDocumentInput,
  type StudentAccountDto,
  type StudentDetail,
  type StudentInput,
  type StudentListItem,
  type StudentListQuery,
  type UpdateGuardianLinkInput,
  type UpdateStudentInput,
  type ClassCountsDto,
} from '@educore/validation';
import type {
  GuardianRelationship,
  GuardianRightsInput,
  PaginatedResult,
  PortalChildDto,
  PortalStudentDto,
  SelfProfileDto,
  SelfProfileInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { InvitationService } from '../../core/auth/invitation.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  isUniqueViolation,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import {
  activeCampusId,
  currentContext,
  outsideTransaction,
} from '../../core/context/request-context';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { MAX_EXPORT_ROWS } from '../../core/export/xlsx';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { AdmissionsContract } from '../admissions/admissions.contract';
import { DocumentsService, MAX_PDF_ROWS } from '../documents/documents.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { NumberingService } from '../institution/numbering.service';
import { EnrollmentsService, type Placement } from './enrollments.service';
import { toDetail, toListItem } from './students.mapper';
import { ADMISSION_CONSUMER, StudentsAudit } from './students.events';
import { StudentsRepository, type EnrollmentRow, type GuardianTopic } from './students.repository';
import { StudentsPermissions } from './students.permissions';
import { StudentsScope } from './students.scope';
import { PlanLimitsService } from '../../core/plans/plan-limits.service';

const ADMISSION_ACCEPTED = 'admission.accepted';
const SORTABLE = ['lastName', 'firstName', 'matricule', 'createdAt', 'status'] as const;
/** Fin de parcours : les inscriptions en cours sont closes. */
const CLOSING: StudentStatus[] = ['graduated', 'dropped_out', 'excluded', 'transferred'];
const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
/** Envoi groupé des invitations : dossiers examinés au plus par bilan. */
const MAX_ACCOUNT_BATCH = 3000;
/** Dossiers clos auxquels on n'ouvre pas d'espace (les diplômés gardent l'espace « Anciens »). */
const NO_ACCOUNT_STATUSES: StudentStatus[] = ['dropped_out', 'excluded', 'transferred'];

/** Champs du dossier au format Prisma (dates ISO → Date). */
function studentData(input: UpdateStudentInput): Prisma.StudentUncheckedUpdateInput {
  const { birthDate, ...rest } = input;
  return {
    ...rest,
    ...(birthDate !== undefined ? { birthDate: birthDate ? fromIsoDate(birthDate) : null } : {}),
  };
}

function portalStudent(row: {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  photoFileId: string | null;
  status: StudentStatus;
  enrollments: EnrollmentRow[];
}): PortalStudentDto {
  const e = row.enrollments[0];
  return {
    id: row.id,
    matricule: row.matricule,
    firstName: row.firstName,
    lastName: row.lastName,
    hasPhoto: !!row.photoFileId,
    graduated: row.status === 'graduated',
    enrollment: e
      ? {
          academicYearId: e.academicYearId,
          academicYearName: e.academicYear.name,
          programName: e.program.name,
          levelName: e.level.name,
          classId: e.classId,
          className: e.academicClass?.name ?? null,
        }
      : null,
  };
}

const fullName = (s: { firstName: string; lastName: string }) =>
  `${s.lastName.toUpperCase()} ${s.firstName}`;

/**
 * Dossiers étudiants (PRD Module 03) : création manuelle ou à partir d'une admission, détection des doublons,
 * matricule unique, statuts tracés, tuteurs, pièces et photo. La lecture est limitée à la portée de l'utilisateur.
 */
@Injectable()
export class StudentsService implements OnModuleInit {
  private readonly logger = new Logger(StudentsService.name);

  constructor(
    private readonly repository: StudentsRepository,
    private readonly scope: StudentsScope,
    private readonly enrollments: EnrollmentsService,
    private readonly numbering: NumberingService,
    private readonly years: AcademicYearsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly events: DomainEventsService,
    private readonly admissions: AdmissionsContract,
    private readonly documents: DocumentsService,
    private readonly limits: PlanLimitsService,
    private readonly invitations: InvitationService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe<AdmissionAcceptedPayload>(
      ADMISSION_ACCEPTED,
      ADMISSION_CONSUMER,
      (event, tx) => this.createFromAdmission(event.payload, tx),
    );
  }

  // ─── Lecture ─────────────────────────────────────────────────────────────────

  /** Filtres de liste : l'inscription affichée est celle de l'année demandée (année de travail par défaut). */
  private async listFilters(query: StudentListQuery) {
    const scope = await this.scope.where();
    const academicYearId = query.academicYearId ?? (await this.years.resolveActive())?.id;
    const enrollmentWhere: Prisma.StudentEnrollmentWhereInput = {
      status: { not: 'cancelled' },
      ...(academicYearId ? { academicYearId } : {}),
    };
    const campusId = query.campusId ?? activeCampusId();
    const placementFilter: Prisma.StudentEnrollmentWhereInput = {
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.levelId ? { levelId: query.levelId } : {}),
      ...(query.classId ? { classId: query.classId } : {}),
      ...(campusId ? { campusId } : {}),
    };
    const and: Prisma.StudentWhereInput[] = [];
    if (scope) and.push(scope);
    if (query.status) and.push({ status: query.status });
    if (Object.keys(placementFilter).length > 0) {
      and.push({ enrollments: { some: { ...enrollmentWhere, ...placementFilter } } });
      Object.assign(enrollmentWhere, placementFilter);
    }
    if (query.q) {
      const words = query.q.split(/\s+/).filter(Boolean).slice(0, 4);
      for (const word of words) {
        and.push({
          OR: [
            { lastName: { contains: word, mode: 'insensitive' } },
            { firstName: { contains: word, mode: 'insensitive' } },
            { matricule: { contains: word, mode: 'insensitive' } },
            { phone: { contains: word } },
            { email: { contains: word, mode: 'insensitive' } },
          ],
        });
      }
    }
    const orderBy = orderByFrom(query.sort, SORTABLE, [
      { lastName: 'asc' },
      { firstName: 'asc' },
    ]) as Prisma.StudentOrderByWithRelationInput[];
    return { where: { AND: and }, orderBy, enrollmentWhere };
  }

  async list(query: StudentListQuery): Promise<PaginatedResult<StudentListItem>> {
    const { where, orderBy, enrollmentWhere } = await this.listFilters(query);
    const [rows, total] = await this.repository.listStudents(
      where,
      orderBy,
      skipTake(query),
      enrollmentWhere,
    );
    return paginated(rows.map(toListItem), total, query);
  }

  /** Lignes d'un export (Excel ou PDF) : au plus `max` dossiers, sinon on demande de filtrer. */
  async exportRows(query: StudentListQuery, max = MAX_EXPORT_ROWS): Promise<StudentListItem[]> {
    const { where, orderBy, enrollmentWhere } = await this.listFilters(query);
    const [rows, total] = await this.repository.listStudents(
      where,
      orderBy,
      { skip: 0, take: max },
      enrollmentWhere,
    );
    if (total > max) {
      throw new ApiException(
        400,
        'EXPORT_TOO_LARGE',
        `L'export est limité à ${max.toLocaleString('fr-SN')} lignes : précisez les filtres.`,
      );
    }
    return rows.map(toListItem);
  }

  async exportPdf(query: StudentListQuery) {
    const rows = await this.exportRows(query, MAX_PDF_ROWS);
    return this.documents.table({
      title: 'Liste des étudiants',
      subtitle: query.q ? `Recherche : ${query.q}` : null,
      columns: [
        'Matricule',
        'Nom et prénom(s)',
        'Sexe',
        'Naissance',
        'Formation',
        'Niveau',
        'Classe',
        'Statut',
      ],
      rows: rows.map((r) => [
        r.matricule,
        fullName(r),
        r.sex,
        r.birthDate ? r.birthDate.split('-').reverse().join('/') : '',
        r.enrollment?.programName ?? '',
        r.enrollment?.levelName ?? '',
        r.enrollment?.className ?? 'À affecter',
        STUDENT_STATUS_LABELS[r.status],
      ]),
      fileName: 'etudiants.pdf',
    });
  }

  /** Dossier dans la portée de l'utilisateur : hors portée ou d'un autre établissement → 404. */
  private async visible(id: string, topic?: GuardianTopic) {
    const row = await this.repository.findScoped(id, await this.scope.where(topic));
    if (!row) throw notFound('Étudiant introuvable.');
    return row;
  }

  /**
   * Étudiants visibles par l'utilisateur (contrat public pour les autres modules, ex. documents émis) :
   * `null` = tous les dossiers de l'établissement.
   */
  async visibleIds(topic?: GuardianTopic): Promise<string[] | null> {
    const where = await this.scope.where(topic);
    return where ? this.repository.idsWhere(where) : null;
  }

  /** Classes d'un étudiant visible (inscriptions actives) ; hors portée → 404. */
  async classIdsOf(studentId: string): Promise<string[]> {
    await this.visible(studentId);
    return this.repository.activeClassIds({ id: studentId });
  }

  /** Matricule et nom de dossiers déjà autorisés par l'appelant (ex. rendus d'exercices, module 17). */
  async portalNames(ids: string[]): Promise<{ id: string; matricule: string; name: string }[]> {
    const rows = await this.repository.namesByIds(ids);
    return rows.map((r) => ({
      id: r.id,
      matricule: r.matricule,
      name: `${r.lastName.toUpperCase()} ${r.firstName}`,
    }));
  }

  /** Dossier étudiant du compte lui-même (pas ses enfants) ; null s'il n'en a pas. */
  async ownStudentId(userId: string): Promise<string | null> {
    return (await this.repository.findByUser(userId))?.id ?? null;
  }

  /** Classes des étudiants liés à un compte : le sien (étudiant) et ceux dont il est tuteur. */
  ownClassIds(userId: string): Promise<string[]> {
    return this.repository.activeClassIds({
      OR: [{ userId }, { guardians: { some: { guardian: { userId, deletedAt: null } } } }],
    });
  }

  /** Formations suivies (inscriptions actives) par l'étudiant lié au compte (bibliothèque numérique, module 22). */
  ownProgramIds(userId: string): Promise<string[]> {
    return this.repository.activeProgramIds({ userId });
  }

  /**
   * Liste d'appel d'une classe (contrat public, module 11) : l'appelant a déjà vérifié l'accès à la classe
   * (enseignant affecté ou droit complet).
   */
  async classRoster(classId: string): Promise<
    Array<{
      id: string;
      matricule: string;
      firstName: string;
      lastName: string;
      hasPhoto: boolean;
      programId: string;
    }>
  > {
    return (await this.repository.classRoster(classId)).map((r) => ({
      id: r.student.id,
      matricule: r.student.matricule,
      firstName: r.student.firstName,
      lastName: r.student.lastName,
      hasPhoto: r.student.photoFileId !== null,
      programId: r.programId,
    }));
  }

  /**
   * Étudiants liés à un compte : le sien (étudiant) et ceux dont il est tuteur (contrat public, module 11) ; avec
   * `topic`, seulement les enfants dont le lien autorise ce sujet (module 17).
   */
  async ownStudentIds(userId: string, topic?: GuardianTopic): Promise<string[]> {
    const [own, children] = await Promise.all([
      this.repository.findByUser(userId),
      this.repository.guardianStudentIds(userId, topic),
    ]);
    return [...new Set([...(own ? [own.id] : []), ...children])];
  }

  /** Formation, année et classe de l'inscription active (seuils d'absence, module 11). */
  activeEnrollment(
    studentId: string,
  ): Promise<{ programId: string; academicYearId: string; classId: string | null } | null> {
    return this.repository.currentEnrollment(studentId);
  }

  /**
   * Vérifie qu'un dossier est dans la portée de l'utilisateur (sinon 404) : contrat public. Avec `topic`, un tuteur
   * sans l'autorisation correspondante sur son lien reçoit 404.
   */
  async assertVisible(
    id: string,
    topic?: GuardianTopic,
  ): Promise<{ id: string; firstName: string; lastName: string }> {
    const row = await this.visible(id, topic);
    return { id: row.id, firstName: row.firstName, lastName: row.lastName };
  }

  // ─── Portails (module 17) : contrat public ───

  /** Dossier de l'étudiant connecté et enfants liés au compte (avec les droits de chaque lien). */
  async portalProfile(
    userId: string,
  ): Promise<{ student: PortalStudentDto | null; children: PortalChildDto[] }> {
    const links = await this.repository.guardianLinksOfUser(userId);
    const rows = await this.repository.portalStudents({
      OR: [{ userId }, { id: { in: links.map((l) => l.studentId) } }],
    });
    const own = rows.find((r) => r.userId === userId) ?? null;
    const byId = new Map(rows.map((r) => [r.id, r]));
    const children: PortalChildDto[] = [];
    for (const link of links) {
      const row = byId.get(link.studentId);
      if (!row) continue;
      children.push({
        ...portalStudent(row),
        linkId: link.id,
        relationship: link.relationship as GuardianRelationship,
        rights: {
          results: link.canViewResults,
          attendance: link.canViewAttendance,
          finance: link.canViewFinance,
        },
      });
    }
    return { student: own ? portalStudent(own) : null, children };
  }

  /** Coordonnées de l'étudiant connecté et ses tuteurs ; 404 sans dossier lié au compte. */
  async selfProfile(): Promise<Omit<SelfProfileDto, 'canRestrictGuardians'>> {
    const userId = currentUserId();
    const [row] = userId ? await this.repository.portalStudents({ userId }) : [];
    if (!row) throw notFound('Aucun dossier étudiant n’est lié à votre compte.');
    return {
      studentId: row.id,
      matricule: row.matricule,
      firstName: row.firstName,
      lastName: row.lastName,
      birthDate: row.birthDate ? toIsoDate(row.birthDate) : null,
      address: row.address,
      phone: row.phone,
      email: row.email,
      emergencyContactName: row.emergencyContactName,
      emergencyContactPhone: row.emergencyContactPhone,
      guardians: row.guardians.map((g) => ({
        linkId: g.id,
        firstName: g.guardian.firstName,
        lastName: g.guardian.lastName,
        relationship: g.relationship as GuardianRelationship,
        rights: {
          results: g.canViewResults,
          attendance: g.canViewAttendance,
          finance: g.canViewFinance,
        },
      })),
    };
  }

  /** L'étudiant modifie ses champs personnels autorisés (PRD §8 règle 13) ; tracé dans l'audit. */
  async updateSelf(input: SelfProfileInput): Promise<void> {
    const userId = currentUserId();
    const row = userId ? await this.repository.findByUser(userId) : null;
    if (!row) throw notFound('Aucun dossier étudiant n’est lié à votre compte.');
    const changed = Object.keys(input) as (keyof SelfProfileInput)[];
    if (changed.length === 0) return;
    await this.repository.updateStudent(row.id, { ...input, updatedById: userId });
    await this.audit.log({
      action: StudentsAudit.selfUpdated,
      entity: 'student',
      entityId: row.id,
      before: Object.fromEntries(changed.map((k) => [k, row[k] ?? null])),
      after: input,
    });
  }

  /**
   * L'étudiant restreint (ou rouvre) l'accès d'un de ses tuteurs. La règle d'âge et le réglage de l'établissement
   * sont vérifiés par le portail (module 17) avant l'appel ; ici, le lien doit appartenir à son propre dossier.
   */
  async setOwnGuardianRights(linkId: string, input: GuardianRightsInput): Promise<void> {
    const userId = currentUserId();
    const own = userId ? await this.repository.findByUser(userId) : null;
    const link = await this.repository.findLink(linkId);
    if (!own || !link || link.studentId !== own.id) throw notFound('Lien introuvable.');
    const data = {
      ...(input.results !== undefined ? { canViewResults: input.results } : {}),
      ...(input.attendance !== undefined ? { canViewAttendance: input.attendance } : {}),
      ...(input.finance !== undefined ? { canViewFinance: input.finance } : {}),
    };
    await this.repository.updateLink(link.id, data);
    await this.audit.log({
      action: StudentsAudit.guardianRightsRestricted,
      entity: 'student_guardian',
      entityId: link.id,
      before: {
        canViewResults: link.canViewResults,
        canViewAttendance: link.canViewAttendance,
        canViewFinance: link.canViewFinance,
      },
      after: data,
    });
  }

  /** Effectif d'une classe (contrôle de capacité des salles, module 10). */
  async classCounts(academicYearId: string): Promise<ClassCountsDto> {
    const rows = await this.repository.enrollmentCounts(academicYearId, await this.scope.where());
    const counts: ClassCountsDto = { classes: {}, unassigned: {} };
    for (const r of rows) {
      if (r.classId) counts.classes[r.classId] = (counts.classes[r.classId] ?? 0) + r._count._all;
      else counts.unassigned[r.programId] = r._count._all;
    }
    return counts;
  }

  classHeadcount(classId: string): Promise<number> {
    return this.repository.classHeadcount(classId);
  }

  async get(id: string): Promise<StudentDetail> {
    await this.visible(id);
    const row = await this.repository.findStudent(id);
    if (!row) throw notFound('Étudiant introuvable.');
    const [files, users] = await Promise.all([
      this.repository.fileInfos(row.documents.map((d) => d.fileId)),
      this.repository.userNames(row.statusHistory.map((h) => h.actorUserId)),
    ]);
    const detail = toDetail(
      row,
      new Map(files.map((f) => [f.id, f])),
      new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`])),
    );
    // Compte en ligne : réservé à ceux qui peuvent l'ouvrir ou le fermer (l'adresse du compte est personnelle).
    if (currentContext().permissions?.has(StudentsPermissions.update)) {
      detail.account = await this.account(row.id, row.userId);
    }
    return detail;
  }

  private async account(studentId: string, userId: string | null): Promise<StudentAccountDto> {
    if (userId) {
      const user = await this.repository.userEmail(userId);
      return { email: user?.email ?? null, invitation: null };
    }
    const invitation = await this.invitations.openStudentInvitation(studentId);
    return {
      email: null,
      invitation: invitation
        ? { email: invitation.email, expiresAt: invitation.expiresAt.toISOString() }
        : null,
    };
  }

  /**
   * Ouvre l'espace étudiant (module 17) : un compte existant de l'établissement est relié tout de suite, sinon
   * l'étudiant reçoit une invitation par e-mail pour créer son compte. Sans adresse au dossier, celle-ci y est
   * enregistrée. Renvoyer l'invitation = rappeler cette route (le lien précédent ne fonctionne plus).
   */
  async openAccount(
    id: string,
    input: OpenStudentAccountInput,
  ): Promise<{ status: 'linked' | 'invited'; student: StudentDetail }> {
    await this.visible(id);
    const row = await this.repository.findStudentBasic(id);
    if (!row) throw notFound('Étudiant introuvable.');
    if (row.userId) {
      throw conflict(
        'STUDENT_ALREADY_LINKED',
        'Ce dossier a déjà un compte en ligne. Fermez d’abord l’accès pour en relier un autre.',
      );
    }
    const result = await this.invitations.openStudentSpace(id, input.email);
    if (!row.email) {
      await this.repository.updateStudent(id, { email: input.email, updatedById: currentUserId() });
    }
    return { status: result.status, student: await this.get(id) };
  }

  /**
   * Bilan avant l'envoi groupé (liste filtrée, 3 000 dossiers au plus) : à inviter, invitation en attente, sans
   * adresse valable, déjà ouverts. Les dossiers abandonnés, exclus ou transférés sont ignorés.
   */
  async accountsPreview(query: StudentListQuery): Promise<StudentAccountsPreview> {
    const { where } = await this.listFilters(query);
    const rows = await this.repository.accountCandidates(where, MAX_ACCOUNT_BATCH + 1);
    if (rows.length > MAX_ACCOUNT_BATCH) {
      throw new ApiException(
        400,
        'TOO_MANY_STUDENTS',
        `L'envoi groupé est limité à ${MAX_ACCOUNT_BATCH.toLocaleString('fr-SN')} étudiants : précisez les filtres (formation, classe…).`,
      );
    }
    const preview: StudentAccountsPreview = {
      toInvite: [],
      pending: [],
      withoutEmail: [],
      linked: 0,
      closed: 0,
    };
    for (const r of rows) {
      if (r.userId) {
        preview.linked += 1;
        continue;
      }
      if (NO_ACCOUNT_STATUSES.includes(r.status)) {
        preview.closed += 1;
        continue;
      }
      const email = r.email ? emailSchema.safeParse(r.email) : null;
      const target = {
        id: r.id,
        matricule: r.matricule,
        name: `${r.lastName} ${r.firstName}`,
        email: r.email,
      };
      if (!email?.success) preview.withoutEmail.push(target);
      else if (r.accountInvitations.length > 0) preview.pending.push(target);
      else preview.toInvite.push(target);
    }
    return preview;
  }

  /**
   * Envoi groupé, un lot à la fois (l'écran enchaîne les lots et montre l'avancement) : invitation à l'adresse du
   * dossier, ou compte existant relié. Un dossier en échec n'arrête pas le lot ; il est signalé avec son motif.
   */
  async openAccounts(input: OpenStudentAccountsInput): Promise<OpenStudentAccountsResult> {
    const rows = await this.repository.scopedForAccounts(
      input.studentIds,
      await this.scope.where(),
    );
    const byId = new Map(rows.map((r) => [r.id, r]));
    const results: OpenStudentAccountsResult['results'] = [];
    for (const studentId of input.studentIds) {
      const row = byId.get(studentId);
      if (!row) {
        results.push({ studentId, status: 'error', message: 'Étudiant introuvable.' });
        continue;
      }
      if (row.userId) {
        results.push({ studentId, status: 'skipped', message: 'Espace déjà ouvert.' });
        continue;
      }
      if (NO_ACCOUNT_STATUSES.includes(row.status)) {
        results.push({ studentId, status: 'skipped', message: 'Dossier clos.' });
        continue;
      }
      const email = row.email ? emailSchema.safeParse(row.email) : null;
      if (!email?.success) {
        results.push({ studentId, status: 'error', message: 'Pas d’adresse e-mail valable.' });
        continue;
      }
      try {
        const result = await this.invitations.openStudentSpace(studentId, email.data);
        results.push({ studentId, status: result.status });
      } catch (error) {
        if (!(error instanceof ApiException)) throw error;
        results.push({ studentId, status: 'error', message: error.message });
      }
    }
    return { results };
  }

  /** Ferme l'espace étudiant : le compte n'est plus relié au dossier, l'invitation en attente est révoquée. */
  async closeAccount(id: string): Promise<StudentDetail> {
    await this.visible(id);
    await this.invitations.closeStudentSpace(id);
    return this.get(id);
  }

  /** Dossiers ressemblants (avant création) : même identité, même téléphone ou même e-mail. */
  async duplicates(
    query: DuplicateQuery,
    client?: TenantTransactionClient,
  ): Promise<DuplicateCandidate[]> {
    const birthDate = query.birthDate ? fromIsoDate(query.birthDate) : null;
    const rows = await this.repository.possibleDuplicates(
      {
        firstName: query.firstName,
        lastName: query.lastName,
        birthDate,
        phone: query.phone || null,
        email: query.email || null,
      },
      client,
    );
    const same = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;
    return rows.map((r) => {
      const reasons: string[] = [];
      if (same(r.firstName, query.firstName) && same(r.lastName, query.lastName)) {
        reasons.push(birthDate ? 'Même nom, prénom et date de naissance' : 'Même nom et prénom');
      }
      if (query.phone && r.phone === query.phone) reasons.push('Même téléphone');
      if (query.email && r.email && same(r.email, query.email)) reasons.push('Même e-mail');
      return {
        id: r.id,
        matricule: r.matricule,
        name: fullName(r),
        birthDate: r.birthDate ? toIsoDate(r.birthDate) : null,
        phone: r.phone,
        email: r.email,
        reasons,
      };
    });
  }

  // ─── Création et modification ────────────────────────────────────────────────

  /**
   * Crée un dossier (statut « en attente ») avec son matricule, et l'inscrit si une inscription est fournie.
   * Des dossiers ressemblants bloquent la création tant qu'elle n'est pas confirmée (409 POSSIBLE_DUPLICATE).
   */
  async create(input: CreateStudentInput): Promise<StudentDetail> {
    const student = input.student;
    if (!input.confirmDuplicate) {
      const found = await this.duplicates({
        firstName: student.firstName,
        lastName: student.lastName,
        birthDate: student.birthDate ?? undefined,
        phone: student.phone ?? undefined,
        email: student.email ?? undefined,
      });
      if (found.length > 0) {
        throw conflict(
          'POSSIBLE_DUPLICATE',
          'Des dossiers ressemblants existent déjà. Vérifiez-les, puis confirmez la création si c’est bien un nouvel étudiant.',
          { duplicates: found },
        );
      }
    }
    const placement = input.enrollment ? await this.enrollments.placement(input.enrollment) : null;
    const id = await this.repository.tx(async (tx) => {
      const created = await this.insertStudent(tx, student, {
        academicYearId: input.enrollment?.academicYearId ?? null,
        programId: input.enrollment?.programId ?? null,
        reason: 'Création du dossier.',
      });
      if (placement && input.enrollment) {
        await this.enrollments.enrollIn(tx, created, placement, {
          type: input.enrollment.type,
          isSecondary: false,
          enrolledOn: input.enrollment.enrolledOn,
          notes: input.enrollment.notes,
        });
      }
      await this.audit.log(
        {
          action: StudentsAudit.created,
          entity: 'student',
          entityId: created.id,
          after: { matricule: created.matricule, ...student },
        },
        tx,
      );
      return created.id;
    });
    return this.get(id);
  }

  /**
   * Dossier repris d'une promotion passée (import d'une promotion, module 13) : matricule d'origine conservé, dossier
   * actif le temps de l'import (les délibérations ne lisent que les étudiants actifs).
   */
  async createHistorical(
    tx: TenantTransactionClient,
    student: StudentInput,
    matricule: string,
    placement: { academicYearId: string; programId: string },
  ): Promise<{ id: string; status: StudentStatus }> {
    const created = await this.insertStudent(tx, student, {
      academicYearId: placement.academicYearId,
      programId: placement.programId,
      reason: 'Dossier repris d’une promotion passée (import).',
      matricule,
    });
    await this.repository.changeStatus(tx, {
      institutionId: currentInstitutionId(),
      studentId: created.id,
      from: 'pending',
      to: 'active',
      reason: 'Dossier repris d’une promotion passée (import).',
      actorUserId: currentUserId(),
    });
    await this.audit.log(
      {
        action: StudentsAudit.created,
        entity: 'student',
        entityId: created.id,
        after: { matricule, ...student, source: 'history_import' },
      },
      tx,
    );
    return { id: created.id, status: 'active' };
  }

  /** Dossier créé par l'import (lignes déjà contrôlées), inscrit dans sa classe le cas échéant. */
  async createImported(
    tx: TenantTransactionClient,
    student: StudentInput,
    placement: Placement | null,
  ): Promise<string> {
    const created = await this.insertStudent(tx, student, {
      academicYearId: placement?.academicYearId ?? null,
      programId: placement?.programId ?? null,
      reason: 'Import de dossiers.',
    });
    if (placement) {
      await this.enrollments.enrollIn(tx, created, placement, {
        type: 'first',
        isSecondary: false,
      });
    }
    return created.id;
  }

  /** Insère le dossier avec un matricule attribué dans la même transaction (aucun numéro perdu en cas d'échec). */
  private async insertStudent(
    tx: TenantTransactionClient,
    input: StudentInput,
    options: {
      academicYearId: string | null;
      /** Formation : le matricule peut en contenir le code ({PROG}), avec un compteur par formation. */
      programId?: string | null;
      reason: string;
      userId?: string;
      applicationId?: string;
      /** Matricule d'origine (dossier repris d'une promotion passée) : la numérotation n'est pas utilisée. */
      matricule?: string;
    },
  ) {
    // Module 19 : limite d'étudiants de l'offre souscrite.
    await this.limits.assertCanAdd('students', 1, tx);
    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    // Le matricule dépend de l'année académique (remise à zéro annuelle) : année de l'inscription, sinon année de
    // travail. Sans aucune année, la numérotation serait ambiguë.
    const academicYearId = options.academicYearId ?? (await this.years.resolveActive(tx))?.id;
    if (!academicYearId) {
      throw conflict(
        'NO_ACADEMIC_YEAR',
        'Créez d’abord une année académique (Paramètres → Années académiques) : le matricule en dépend.',
      );
    }
    const program = options.programId
      ? await this.repository.programCode(tx, options.programId)
      : null;
    const matricule =
      options.matricule ??
      (await this.numbering.next('student_matricule', {
        client: tx,
        academicYearId,
        program: program ? { id: program.id, code: program.code } : null,
      }));
    const { birthDate, ...rest } = input;
    const created = await this.repository.createStudent(tx, {
      institutionId,
      matricule,
      ...rest,
      birthDate: birthDate ? fromIsoDate(birthDate) : null,
      userId: options.userId ?? null,
      applicationId: options.applicationId ?? null,
      status: 'pending',
      createdById: actor,
    });
    await this.repository.addHistory(tx, {
      institutionId,
      studentId: created.id,
      from: null,
      to: 'pending',
      reason: options.reason,
      actorUserId: actor,
    });
    return created;
  }

  async update(id: string, input: UpdateStudentInput): Promise<StudentDetail> {
    await this.visible(id);
    const before = await this.repository.findStudentBasic(id);
    if (!before) throw notFound('Étudiant introuvable.');
    await this.repository.updateStudent(id, {
      ...studentData(input),
      updatedById: currentUserId(),
    });
    const changed = Object.keys(input) as (keyof UpdateStudentInput)[];
    await this.audit.log({
      action: StudentsAudit.updated,
      entity: 'student',
      entityId: id,
      before: Object.fromEntries(
        changed.map((k) => [k, (before as Record<string, unknown>)[k] ?? null]),
      ),
      after: input,
    });
    return this.get(id);
  }

  /** Changement de statut : transitions autorisées seulement, motif obligatoire, historique non modifiable. */
  async changeStatus(id: string, input: ChangeStudentStatusInput): Promise<StudentDetail> {
    const row = await this.visible(id);
    if (row.status === input.status) return this.get(id);
    if (!STUDENT_STATUS_TRANSITIONS[row.status].includes(input.status)) {
      throw conflict(
        'INVALID_TRANSITION',
        `Un dossier « ${STUDENT_STATUS_LABELS[row.status]} » ne peut pas passer à « ${STUDENT_STATUS_LABELS[input.status]} ».`,
      );
    }
    const actor = currentUserId();
    await this.repository.tx(async (tx) => {
      const changed = await this.repository.changeStatus(tx, {
        institutionId: currentInstitutionId(),
        studentId: id,
        from: row.status,
        to: input.status,
        reason: input.reason,
        actorUserId: actor,
      });
      if (!changed) {
        throw conflict(
          'STATUS_CHANGED',
          'Le statut vient d’être modifié par quelqu’un d’autre : rechargez la page.',
        );
      }
      if (CLOSING.includes(input.status))
        await this.repository.closeActiveEnrollments(tx, id, actor);
      await this.audit.log(
        {
          action: StudentsAudit.statusChanged,
          entity: 'student',
          entityId: id,
          before: { status: row.status },
          after: { status: input.status, reason: input.reason },
        },
        tx,
      );
    });
    return this.get(id);
  }

  /**
   * Contrat public (module 23c) : passe un étudiant « actif » à « diplômé » dans la transaction de l'appelant
   * (historique, clôture des inscriptions en cours, audit). `already` : il l'était déjà ; `refused` : son statut
   * ne le permet pas (suspendu, exclu…), la scolarité doit d'abord le régulariser.
   */
  async markGraduated(
    tx: TenantTransactionClient,
    studentId: string,
    reason: string,
  ): Promise<'graduated' | 'already' | 'refused'> {
    const row = await tx.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: { status: true },
    });
    if (!row) return 'refused';
    if (row.status === 'graduated') return 'already';
    if (!STUDENT_STATUS_TRANSITIONS[row.status].includes('graduated')) return 'refused';
    const actor = currentUserId();
    const changed = await this.repository.changeStatus(tx, {
      institutionId: currentInstitutionId(),
      studentId,
      from: row.status,
      to: 'graduated',
      reason,
      actorUserId: actor,
    });
    if (!changed) return 'refused';
    await this.repository.closeActiveEnrollments(tx, studentId, actor);
    await this.audit.log(
      {
        action: StudentsAudit.statusChanged,
        entity: 'student',
        entityId: studentId,
        before: { status: row.status },
        after: { status: 'graduated', reason },
      },
      tx,
    );
    return 'graduated';
  }

  // ─── Photo ───────────────────────────────────────────────────────────────────

  async setPhoto(id: string, upload: UploadedImage | undefined): Promise<StudentDetail> {
    const row = await this.visible(id);
    const file = await this.storage.saveImage(upload, { purpose: 'student_photo' });
    await this.repository.updateStudent(id, { photoFileId: file.id, updatedById: currentUserId() });
    await this.audit.log({
      action: StudentsAudit.photoChanged,
      entity: 'student',
      entityId: id,
      before: { photoFileId: row.photoFileId },
      after: { photoFileId: file.id },
    });
    return this.get(id);
  }

  async photo(id: string): Promise<StoredFileContent> {
    const row = await this.visible(id);
    const file = await this.storage.read(row.photoFileId);
    if (!file) throw notFound('Aucune photo.');
    return file;
  }

  // ─── Pièces ──────────────────────────────────────────────────────────────────

  async addDocument(
    id: string,
    fields: { label: string; code?: string | null },
    upload: UploadedImage | undefined,
  ): Promise<StudentDetail> {
    await this.visible(id);
    const file = await this.storage.saveDocument(upload, {
      purpose: 'student_document',
      formats: ['pdf', 'jpeg', 'png', 'webp'],
      maxBytes: DOCUMENT_MAX_BYTES,
    });
    const doc = await this.repository.tx((tx) =>
      this.repository.createDocument(tx, {
        institutionId: currentInstitutionId(),
        studentId: id,
        code: fields.code ?? null,
        label: fields.label,
        fileId: file.id,
        source: 'upload',
        createdById: currentUserId(),
      }),
    );
    await this.audit.log({
      action: StudentsAudit.documentAdded,
      entity: 'student_document',
      entityId: doc.id,
      after: { studentId: id, label: fields.label },
    });
    return this.get(id);
  }

  private async document(studentId: string, documentId: string) {
    await this.visible(studentId);
    const doc = await this.repository.findDocument(studentId, documentId);
    if (!doc) throw notFound('Pièce introuvable.');
    return doc;
  }

  async reviewDocument(
    studentId: string,
    documentId: string,
    input: ReviewStudentDocumentInput,
  ): Promise<StudentDetail> {
    const doc = await this.document(studentId, documentId);
    await this.repository.updateDocument(doc.id, {
      status: input.status,
      comment: input.comment ?? null,
      reviewedById: currentUserId(),
      reviewedAt: new Date(),
    });
    await this.audit.log({
      action: StudentsAudit.documentReviewed,
      entity: 'student_document',
      entityId: doc.id,
      before: { status: doc.status },
      after: input,
    });
    return this.get(studentId);
  }

  /** Retrait d'une pièce (suppression logique : le fichier reste archivé). */
  async removeDocument(studentId: string, documentId: string): Promise<StudentDetail> {
    const doc = await this.document(studentId, documentId);
    await this.repository.updateDocument(doc.id, { deletedAt: new Date() });
    await this.audit.log({
      action: StudentsAudit.documentRemoved,
      entity: 'student_document',
      entityId: doc.id,
      before: { label: doc.label, status: doc.status },
    });
    return this.get(studentId);
  }

  async documentFile(studentId: string, documentId: string): Promise<StoredFileContent> {
    const doc = await this.document(studentId, documentId);
    const file = await this.storage.read(doc.fileId);
    if (!file) throw notFound('Pièce introuvable.');
    return file;
  }

  // ─── Tuteurs ─────────────────────────────────────────────────────────────────

  async searchGuardians(q: string): Promise<GuardianOption[]> {
    if (q.trim().length < 2) return [];
    const rows = await this.repository.searchGuardians(q.trim());
    return rows.map((g) => ({
      id: g.id,
      name: `${g.firstName} ${g.lastName}`,
      phone: g.phone,
      email: g.email,
    }));
  }

  /** Lie un tuteur existant (fratrie) ou nouveau. Un seul tuteur principal ; le premier lié l'est d'office. */
  async linkGuardian(studentId: string, input: GuardianLinkInput): Promise<StudentDetail> {
    await this.visible(studentId);
    if (input.guardianId && !(await this.repository.findGuardian(input.guardianId))) {
      throw notFound('Tuteur introuvable.');
    }
    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    try {
      const linkId = await this.repository.tx(async (tx) => {
        const guardianId =
          input.guardianId ??
          (
            await this.repository.createGuardian(tx, {
              institutionId,
              ...input.guardian!,
              createdById: actor,
            })
          ).id;
        const isPrimary =
          input.isPrimary || (await this.repository.countLinks(tx, studentId)) === 0;
        if (isPrimary) await this.repository.clearPrimary(tx, studentId);
        const link = await this.repository.createLink(tx, {
          institutionId,
          studentId,
          guardianId,
          relationship: input.relationship,
          isPrimary,
          canViewResults: input.canViewResults,
          canViewAttendance: input.canViewAttendance,
          canViewFinance: input.canViewFinance,
        });
        return link.id;
      });
      await this.audit.log({
        action: StudentsAudit.guardianLinked,
        entity: 'student_guardian',
        entityId: linkId,
        after: {
          studentId,
          guardianId: input.guardianId ?? null,
          relationship: input.relationship,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('GUARDIAN_ALREADY_LINKED', 'Ce tuteur est déjà lié à cet étudiant.');
      }
      throw error;
    }
    return this.get(studentId);
  }

  private async link(linkId: string) {
    const link = await this.repository.findLink(linkId);
    if (!link) throw notFound('Lien introuvable.');
    await this.visible(link.studentId);
    return link;
  }

  async updateGuardianLink(linkId: string, input: UpdateGuardianLinkInput): Promise<StudentDetail> {
    const link = await this.link(linkId);
    const { guardian, ...rights } = input;
    await this.repository.tx(async (tx) => {
      if (guardian && Object.keys(guardian).length > 0) {
        await this.repository.updateGuardian(
          link.guardianId,
          { ...guardian, updatedById: currentUserId() },
          tx,
        );
      }
      if (rights.isPrimary) await this.repository.clearPrimary(tx, link.studentId, link.id);
      if (Object.keys(rights).length > 0) await this.repository.updateLink(link.id, rights, tx);
    });
    await this.audit.log({
      action: StudentsAudit.guardianUpdated,
      entity: 'student_guardian',
      entityId: link.id,
      before: link,
      after: input,
    });
    return this.get(link.studentId);
  }

  async unlinkGuardian(linkId: string): Promise<StudentDetail> {
    const link = await this.link(linkId);
    await this.repository.deleteLink(link.id);
    await this.audit.log({
      action: StudentsAudit.guardianUnlinked,
      entity: 'student_guardian',
      entityId: link.id,
      before: link,
    });
    return this.get(link.studentId);
  }

  // ─── Admission acceptée (module 06) ──────────────────────────────────────────

  /**
   * Abonné de `admission.accepted` : crée l'étudiant (ou reprend celui du même compte), son matricule, sa première
   * inscription et recopie les pièces validées. Classe affectée d'office s'il n'en existe qu'une pour la formation
   * et le niveau, sinon « à affecter » (D-28). Idempotent : une candidature déjà reliée n'est pas retraitée.
   */
  async createFromAdmission(
    p: AdmissionAcceptedPayload,
    tx: TenantTransactionClient,
  ): Promise<void> {
    if (await this.repository.findByApplication(p.applicationId, tx)) return;
    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    const existing = await this.repository.findByUser(p.applicantUserId, tx);
    const student =
      existing ??
      (await this.insertStudent(
        tx,
        {
          ...p.identity,
          lastDiploma: p.academic.lastDiploma,
          diplomaYear: p.academic.diplomaYear,
          previousSchool: p.academic.previousSchool,
        },
        {
          academicYearId: p.academicYearId,
          programId: p.programId,
          reason: `Admission (dossier ${p.applicationNumber ?? p.applicationId.slice(0, 8)}).`,
          userId: p.applicantUserId,
          applicationId: p.applicationId,
        },
      ));
    if (existing && !existing.applicationId) {
      await this.repository.updateStudent(existing.id, { applicationId: p.applicationId }, tx);
    }

    let enrolled = false;
    if (p.levelId) {
      // Lecture de la structure (module 03) hors de la transaction de l'abonné : voir outsideTransaction.
      const placement = await outsideTransaction(() =>
        this.admissionPlacement(p.academicYearId, p.programId, p.levelId!),
      );
      const current = placement
        ? await this.repository.activeEnrollment(student.id, p.academicYearId, tx)
        : null;
      if (placement && !current) {
        await this.enrollments.enrollIn(tx, student, placement, {
          type: existing ? 're_enrollment' : 'first',
          isSecondary: false,
          reason: 'Inscription après admission.',
        });
        enrolled = true;
      }
    }

    for (const d of p.documents) {
      await this.repository.createDocument(tx, {
        institutionId,
        studentId: student.id,
        code: d.code,
        label: d.label,
        fileId: d.fileId,
        status: 'validated',
        source: 'admission',
        reviewedAt: new Date(),
        createdById: actor,
      });
    }
    await this.admissions.linkStudent(tx, p.applicationId, student.id);
    await this.audit.log(
      {
        action: StudentsAudit.createdFromAdmission,
        entity: 'student',
        entityId: student.id,
        after: {
          applicationId: p.applicationId,
          matricule: student.matricule,
          reused: !!existing,
          enrolled,
          type: enrolled ? ENROLLMENT_TYPE_LABELS[existing ? 're_enrollment' : 'first'] : null,
        },
      },
      tx,
    );
  }

  /**
   * Placement d'une admission : classe unique si elle a de la place, sinon inscription « à affecter ».
   * Une structure devenue invalide (année close, formation archivée) laisse le dossier « en attente », sans
   * bloquer la livraison de l'événement : la scolarité l'inscrira à la main.
   */
  private async admissionPlacement(
    academicYearId: string,
    programId: string,
    levelId: string,
  ): Promise<Placement | null> {
    const base = { academicYearId, programId, levelId };
    try {
      const classId = await this.enrollments.soleClass(academicYearId, programId, levelId);
      if (classId) {
        try {
          return await this.enrollments.placement({ ...base, classId });
        } catch (error) {
          if (!(error instanceof ApiException) || error.code !== 'CLASS_FULL') throw error;
        }
      }
      return await this.enrollments.placement({ ...base, classId: null });
    } catch (error) {
      if (error instanceof ApiException) {
        this.logger.warn(`Admission sans inscription automatique : ${error.message}`);
        return null;
      }
      throw error;
    }
  }
}

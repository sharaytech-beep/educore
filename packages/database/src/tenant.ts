/**
 * Isolation des établissements côté application (DECISIONS D-06) : verrous 1 et 2.
 *
 *  1. Le contexte de l'établissement courant est porté par AsyncLocalStorage (`tenantStorage`).
 *  2. L'extension Prisma `withTenantIsolation` ajoute `institutionId` à toute lecture et écriture des modèles
 *     d'établissement, refuse une requête sans contexte, et pose la variable PostgreSQL lue par la RLS (verrou 3)
 *     dans la même transaction que la requête.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { Prisma, type PrismaClient } from '@prisma/client';

export interface TenantStore {
  /** Établissement courant. Absent : aucune donnée d'établissement n'est accessible. */
  institutionId?: string;
  /** Vrai à l'intérieur de `runInTenantTransaction` : la variable RLS est déjà posée sur la connexion. */
  inTransaction?: boolean;
}

export const tenantStorage = new AsyncLocalStorage<TenantStore>();

/**
 * Modèles dont chaque ligne appartient à un établissement. Toute nouvelle table d'établissement DOIT être ajoutée ici
 * (un test vérifie que chaque modèle ayant un champ institutionId y figure).
 * `platformRows` : les lignes sans établissement sont permises en création (événements de plateforme).
 */
export const TENANT_MODELS: Readonly<Record<string, { platformRows?: boolean }>> = {
  UserInstitution: {},
  Invitation: {},
  Role: {},
  RolePermission: {},
  UserRole: {},
  ExceptionalAccessGrant: {},
  StoredFile: {},
  InstitutionSignatory: {},
  Campus: {},
  Department: {},
  Room: {},
  AcademicYear: {},
  AcademicPeriod: {},
  NumberingSequence: {},
  NumberingCounter: {},
  InstitutionModule: {},
  Notification: {},
  Degree: {},
  Program: {},
  Specialization: {},
  Level: {},
  Subject: {},
  Curriculum: {},
  TeachingUnit: {},
  CurriculumSubject: {},
  AcademicClass: {},
  GradingRule: {},
  DomainEvent: {},
  DomainEventDelivery: {},
  AdmissionCampaign: {},
  AdmissionCampaignProgram: {},
  RequiredDocument: {},
  Application: {},
  ApplicationStatusHistory: {},
  ApplicationDocument: {},
  ApplicationReview: {},
  AdmissionDecision: {},
  Student: {},
  Guardian: {},
  StudentGuardian: {},
  StudentEnrollment: {},
  StudentStatusHistory: {},
  StudentDocument: {},
  DocumentTemplate: {},
  GeneratedDocument: {},
  DocumentRequest: {},
  Teacher: {},
  TeacherDocument: {},
  TeacherContract: {},
  TeacherAvailability: {},
  TeacherUnavailability: {},
  TeachingAssignment: {},
  TeachingHours: {},
  TeacherVacation: {},
  Schedule: {},
  ScheduleSeries: {},
  ScheduleSession: {},
  RoomBooking: {},
  AttendanceSettings: {},
  AttendanceSession: {},
  AttendanceRecord: {},
  AttendanceCorrection: {},
  AttendanceQrScan: {},
  AbsenceJustification: {},
  AttendanceThreshold: {},
  AttendanceAlert: {},
  GradeScale: {},
  Assessment: {},
  Grade: {},
  GradeCorrection: {},
  ExamSession: {},
  ExamPaper: {},
  ExamSupervisor: {},
  ExamCandidate: {},
  SubjectAverage: {},
  UnitMark: {},
  UnitResponsible: {},
  DeliberationSettings: {},
  Deliberation: {},
  DeliberationJuryMember: {},
  DeliberationResult: {},
  DeliberationResultChange: {},
  DeliberationTransition: {},
  FinanceSettings: {},
  FeeType: {},
  FeeStructure: {},
  FeeItem: {},
  FeeInstallmentPlan: {},
  ThirdPartyPayer: {},
  Invoice: {},
  InvoiceLine: {},
  InvoiceInstallment: {},
  Discount: {},
  PaymentMethod: {},
  Payment: {},
  PaymentAllocation: {},
  Refund: {},
  CashRegister: {},
  CashSession: {},
  CashTransaction: {},
  PaymentIntent: {},
  PaymentDeclaration: {},
  PaymentProviderEvent: {},
  PaymentReminder: {},
  OverdueNotice: {},
  NotificationTemplate: {},
  CommunicationSettings: {},
  NotificationDelivery: {},
  NotificationPreference: {},
  Announcement: {},
  SiteAnnouncement: {},
  HrPosition: {},
  Employee: {},
  EmploymentContract: {},
  LeaveType: {},
  PublicHoliday: {},
  LeaveRequest: {},
  EmployeeAbsence: {},
  EmployeeDocument: {},
  PayrollPeriod: {},
  PayrollItem: {},
  Building: {},
  Equipment: {},
  EquipmentEvent: {},
  MaintenanceJob: {},
  Incident: {},
  AlumniRecord: {},
  AlumniProfile: {},
  AlumniJobOffer: {},
  AnnouncementRecipient: {},
  Conversation: {},
  ConversationParticipant: {},
  Message: {},
  PortalSettings: {},
  CourseMaterial: {},
  MaterialSubmission: {},
  GradeClaim: {},
  LibraryResource: {},
  PartnerOrganization: {},
  InternshipSupervisor: {},
  Internship: {},
  InternshipAttendance: {},
  CareUnit: {},
  RotationPlan: {},
  CompetencyFramework: {},
  Competency: {},
  ClinicalAct: {},
  LogbookEntry: {},
  CompetencyEvaluation: {},
  ReportCache: {},
  DashboardLayout: {},
  AuditLog: { platformRows: true },
  ActivityLog: { platformRows: true },
};

/**
 * Tables de plateforme qui désignent un établissement sans lui appartenir (abonnements, paiements d'abonnement,
 * module 19) : réservées au Super Admin, non filtrées par établissement et sans RLS.
 */
export const PLATFORM_MODELS_WITH_INSTITUTION: readonly string[] = [
  'Subscription',
  'SubscriptionPayment',
];

export class MissingTenantContextError extends Error {
  constructor(model: string, operation: string) {
    super(`Accès à ${model}.${operation} sans établissement courant : refusé.`);
    this.name = 'MissingTenantContextError';
  }
}

export class CrossTenantWriteError extends Error {
  constructor(model: string) {
    super(
      `Tentative d'écrire dans ${model} pour un autre établissement que l'établissement courant : refusé.`,
    );
    this.name = 'CrossTenantWriteError';
  }
}

const CREATE_OPS = new Set(['create', 'createMany', 'createManyAndReturn']);
const WHERE_OPS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
]);

type Args = Record<string, unknown>;

function scopeWhere(where: unknown, institutionId: string): Args {
  const current = (where ?? {}) as Args;
  if (current.institutionId !== undefined && current.institutionId !== institutionId) {
    // Filtre explicite sur un autre établissement : on ne renvoie rien plutôt que de lever une erreur
    // (même comportement qu'une ressource inexistante : 404).
    return { ...current, institutionId, AND: [{ institutionId: current.institutionId }] };
  }
  return { ...current, institutionId };
}

function scopeData(model: string, data: unknown, institutionId: string | null): Args {
  const row = (data ?? {}) as Args;
  if (row.institutionId !== undefined && row.institutionId !== institutionId) {
    throw new CrossTenantWriteError(model);
  }
  return { ...row, institutionId };
}

function assertNoTenantChange(model: string, data: unknown, institutionId: string): void {
  const row = (data ?? {}) as Args;
  if (row.institutionId !== undefined && row.institutionId !== institutionId) {
    throw new CrossTenantWriteError(model);
  }
}

/** Ajoute l'établissement courant aux arguments d'une opération Prisma. Exporté pour les tests. */
export function scopeArgs(
  model: string,
  operation: string,
  args: Args | undefined,
  institutionId: string | null,
): Args {
  const a: Args = { ...(args ?? {}) };

  if (CREATE_OPS.has(operation)) {
    a.data = Array.isArray(a.data)
      ? a.data.map((row) => scopeData(model, row, institutionId))
      : scopeData(model, a.data, institutionId);
    return a;
  }

  if (institutionId === null) throw new MissingTenantContextError(model, operation);

  if (operation === 'upsert') {
    a.where = scopeWhere(a.where, institutionId);
    a.create = scopeData(model, a.create, institutionId);
    assertNoTenantChange(model, a.update, institutionId);
    return a;
  }

  if (WHERE_OPS.has(operation)) {
    a.where = scopeWhere(a.where, institutionId);
    if (operation.startsWith('update')) assertNoTenantChange(model, a.data, institutionId);
    return a;
  }

  throw new Error(`Opération Prisma non prise en charge par l'isolation : ${model}.${operation}`);
}

function setTenantSql(institutionId: string | null): Prisma.Sql {
  return Prisma.sql`SELECT set_config('app.current_institution_id', ${institutionId ?? ''}, true)`;
}

/** Client Prisma soumis à l'isolation des établissements. */
export function withTenantIsolation(base: PrismaClient) {
  return base.$extends({
    name: 'tenant-isolation',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const config = TENANT_MODELS[model];
          if (!config) return query(args);

          const store = tenantStorage.getStore();
          const institutionId = store?.institutionId ?? null;
          if (!institutionId && !(config.platformRows && CREATE_OPS.has(operation))) {
            throw new MissingTenantContextError(model, operation);
          }

          const scoped = scopeArgs(model, operation, args as Args, institutionId) as typeof args;
          if (store?.inTransaction) return query(scoped);

          // Hors transaction explicite : la variable RLS et la requête partagent une transaction courte.
          const [, result] = await base.$transaction([
            base.$queryRaw(setTenantSql(institutionId)),
            query(scoped),
          ]);
          return result;
        },
      },
    },
  });
}

export type TenantPrismaClient = ReturnType<typeof withTenantIsolation>;
export type TenantTransactionClient = Parameters<
  Parameters<TenantPrismaClient['$transaction']>[0]
>[0];

/**
 * Exécute `fn` dans une transaction interactive où la variable RLS est posée une fois pour toutes.
 * À utiliser pour toute opération en plusieurs étapes (et toute opération financière : CLAUDE.md §5.4).
 */
export async function runInTenantTransaction<T>(
  client: TenantPrismaClient,
  fn: (tx: TenantTransactionClient) => Promise<T>,
  options?: {
    isolationLevel?: Prisma.TransactionIsolationLevel;
    maxWait?: number;
    timeout?: number;
  },
): Promise<T> {
  const store = tenantStorage.getStore();
  const institutionId = store?.institutionId;
  if (!institutionId) throw new MissingTenantContextError('transaction', '$transaction');
  return client.$transaction(async (tx) => {
    await tx.$queryRaw(setTenantSql(institutionId));
    return tenantStorage.run({ ...store, inTransaction: true }, async () => await fn(tx));
  }, options);
}

/**
 * Exécute `fn` dans le contexte d'un établissement (utile hors requête HTTP : tâches, seed, tests).
 * Le résultat est attendu À L'INTÉRIEUR du contexte : une requête Prisma ne part qu'au moment où on l'attend.
 */
export function withInstitution<T>(institutionId: string, fn: () => T | Promise<T>): Promise<T> {
  return tenantStorage.run({ institutionId }, async () => await fn());
}

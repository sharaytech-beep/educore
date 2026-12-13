import { DynamicModule, Module } from '@nestjs/common';
import { AuditModule } from './core/audit/audit.module';
import { AuthModule } from './core/auth/auth.module';
import { ConfigModule } from './core/config/config.module';
import type { Env } from './core/config/env';
import { DatabaseModule } from './core/database/database.module';
import { EventsModule } from './core/events/events.module';
import { HealthModule } from './core/health/health.module';
import { LoggerModule } from './core/logger/logger.module';
import { MailModule } from './core/mail/mail.module';
import { PlansModule } from './core/plans/plans.module';
import { RateLimitModule } from './core/rate-limit/rate-limit';
import { RedisModule } from './core/redis/redis.module';
import { StorageModule } from './core/storage/storage.module';
import { WorkspaceModule } from './core/workspace/workspace.module';
import { AcademicsModule } from './modules/academics/academics.module';
import { AdmissionsModule } from './modules/admissions/admissions.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { InstitutionModule } from './modules/institution/institution.module';
import { StudentDocumentsModule } from './modules/student-documents/student-documents.module';
import { StudentsModule } from './modules/students/students.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { DeliberationsModule } from './modules/deliberations/deliberations.module';
import { FinanceModule } from './modules/finance/finance.module';
import { GradesModule } from './modules/grades/grades.module';
import { SchedulesModule } from './modules/schedules/schedules.module';
import { TeachersModule } from './modules/teachers/teachers.module';
import { ClinicalModule } from './modules/clinical/clinical.module';
import { InternshipsModule } from './modules/internships/internships.module';
import { AlumniModule } from './modules/alumni/alumni.module';
import { FacilitiesModule } from './modules/facilities/facilities.module';
import { HrModule } from './modules/hr/hr.module';
import { LibraryModule } from './modules/library/library.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { CommunicationModule } from './modules/communication/communication.module';
import { PortalModule } from './modules/portal/portal.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { PlatformModule } from './modules/platform/platform.module';
import { UsersModule } from './modules/users/users.module';

/**
 * Module racine : socle (core) puis modules métier (apps/api/src/modules/*), ajoutés un par un.
 */
@Module({})
export class AppModule {
  static register(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(env),
        LoggerModule,
        DatabaseModule,
        PlansModule,
        RedisModule,
        MailModule,
        AuditModule,
        StorageModule,
        EventsModule,
        AuthModule,
        RateLimitModule,
        HealthModule,
        WorkspaceModule,
        InstitutionModule,
        DashboardModule,
        NotificationsModule,
        UsersModule,
        AcademicsModule,
        AdmissionsModule,
        TeachersModule,
        StudentsModule,
        StudentDocumentsModule,
        SchedulesModule,
        AttendanceModule,
        GradesModule,
        DeliberationsModule,
        FinanceModule,
        CommunicationModule,
        PortalModule,
        ReportingModule,
        LibraryModule,
        InternshipsModule,
        ClinicalModule,
        HrModule,
        FacilitiesModule,
        AlumniModule,
        PlatformModule,
      ],
    };
  }
}

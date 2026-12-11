import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { DiscountsService } from './discounts.service';
import { FinanceSetupService } from './finance-setup.service';
import {
  DiscountsController,
  FinanceSetupController,
  InvoicesController,
  StudentFinanceController,
} from './finance.controller';
import { FinanceRepository } from './finance.repository';
import { InvoicesService } from './invoices.service';

/**
 * Module 14 : grilles tarifaires et plans d'échéances, facturation automatique à l'inscription (consomme
 * students.enrollment_created) et manuelle, émission numérotée sans trou, avoirs et annulations motivés, remises
 * avec validation au-delà d'un seuil, tiers payeurs. Émet finance.invoice_issued, finance.invoice_cancelled et
 * finance.credit_note_issued. Contrat public : `InvoicesService`.
 */
@Module({
  imports: [InstitutionModule, StudentsModule, TeachersModule, DocumentsModule],
  controllers: [
    FinanceSetupController,
    InvoicesController,
    DiscountsController,
    StudentFinanceController,
  ],
  providers: [FinanceRepository, FinanceSetupService, InvoicesService, DiscountsService],
  exports: [InvoicesService, FinanceSetupService],
})
export class FinanceModule {}

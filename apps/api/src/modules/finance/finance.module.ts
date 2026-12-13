import { Module } from '@nestjs/common';
import { PaymentProviders } from '../../integrations/payments/payment-providers';
import { DocumentsModule } from '../documents/documents.module';
import { InstitutionModule } from '../institution/institution.module';
import { CommunicationModule } from '../communication/communication.module';
import { StudentsModule } from '../students/students.module';
import { TeachersModule } from '../teachers/teachers.module';
import { AllocationLedger } from './allocation.ledger';
import { CashService } from './cash.service';
import { DebtsService } from './debts.service';
import { DiscountsService } from './discounts.service';
import { FinanceReportsService } from './finance-reports.service';
import { FinanceIndicators } from './finance.indicators';
import { FinanceStatsRepository } from './finance-stats.repository';
import { FinanceWorkspace } from './finance.workspace';
import { OnlinePaymentsService } from './online-payments.service';
import { PaymentDeclarationsController } from './payment-declarations.controller';
import { PaymentDeclarationsRepository } from './payment-declarations.repository';
import { PaymentDeclarationsService } from './payment-declarations.service';
import {
  CashController,
  CashSupervisionController,
  DebtsController,
  OnlinePaymentsController,
  PaymentMethodsController,
  PaymentsController,
  RefundsController,
} from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { RefundsService } from './refunds.service';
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
 * Modules 14 et 15 (finances). Module 14 : grilles tarifaires et plans d'échéances, facturation automatique à l'inscription (consomme
 * students.enrollment_created) et manuelle, émission numérotée sans trou, avoirs et annulations motivés, remises
 * avec validation au-delà d'un seuil, tiers payeurs. Émet finance.invoice_issued, finance.invoice_cancelled et
 * finance.credit_note_issued.
 * Module 15 : paiements et affectations (verrous de ligne), trop-perçus, reçus vérifiables, remboursements validés,
 * caisse, impayés et relances (tâche périodique), paiement en ligne (Wave ; Orange Money désactivé, D-67),
 * tableaux financiers, paiements Mobile Money déclarés avec capture d'écran (D-91). Émet finance.payment_received, finance.payment_cancelled, finance.invoice_paid,
 * finance.payment_overdue, finance.refund_paid et
 * finance.payment_declaration_rejected. Contrats publics : `InvoicesService`, `PaymentsService`.
 */
@Module({
  imports: [
    InstitutionModule,
    StudentsModule,
    TeachersModule,
    DocumentsModule,
    CommunicationModule,
  ],
  controllers: [
    FinanceSetupController,
    InvoicesController,
    DiscountsController,
    StudentFinanceController,
    PaymentsController,
    PaymentMethodsController,
    RefundsController,
    CashController,
    CashSupervisionController,
    DebtsController,
    OnlinePaymentsController,
    PaymentDeclarationsController,
  ],
  providers: [
    FinanceRepository,
    FinanceSetupService,
    InvoicesService,
    DiscountsService,
    PaymentsRepository,
    PaymentProviders,
    AllocationLedger,
    PaymentsService,
    RefundsService,
    CashService,
    DebtsService,
    OnlinePaymentsService,
    PaymentDeclarationsRepository,
    PaymentDeclarationsService,
    FinanceReportsService,
    FinanceWorkspace,
    FinanceStatsRepository,
    FinanceIndicators,
  ],
  exports: [InvoicesService, FinanceSetupService, PaymentsService],
})
export class FinanceModule {}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  PAYMENT_CHANNEL_LABELS,
  PAYMENT_STATUS_LABELS,
  allocateCreditSchema,
  cancelPaymentSchema,
  cashExpenseSchema,
  cashRegisterSchema,
  cashSessionListQuerySchema,
  closeCashSessionSchema,
  debtorListQuerySchema,
  financeReportQuerySchema,
  openCashSessionSchema,
  payOnlineSchema,
  paymentListQuerySchema,
  paymentMethodSchema,
  paymentSchema,
  refundDecisionSchema,
  refundListQuerySchema,
  refundPaySchema,
  refundRejectSchema,
  refundSchema,
  reminderListQuerySchema,
  reminderSchema,
  uuidSchema,
  type AllocateCreditInput,
  type CancelPaymentInput,
  type CashExpenseInput,
  type CashRegisterInput,
  type CashSessionListQuery,
  type CloseCashSessionInput,
  type DebtorListQuery,
  type FinanceReportQuery,
  type OpenCashSessionInput,
  type PayOnlineInput,
  type PaymentInput,
  type PaymentListQuery,
  type PaymentMethodInput,
  type RefundDecisionInput,
  type RefundInput,
  type RefundListQuery,
  type RefundPayInput,
  type RefundRejectInput,
  type ReminderInput,
  type ReminderListQuery,
} from '@educore/validation';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { Public, RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { sendXlsx } from '../../core/export/xlsx';
import { RateLimit } from '../../core/rate-limit/rate-limit';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { CashService } from './cash.service';
import { DebtsService } from './debts.service';
import { FinanceReportsService } from './finance-reports.service';
import { FinancePermissions as P } from './finance.permissions';
import { OnlinePaymentsService } from './online-payments.service';
import { PaymentsService } from './payments.service';
import { RefundsService } from './refunds.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const listPipe = new ZodValidationPipe(paymentListQuerySchema);
const debtorPipe = new ZodValidationPipe(debtorListQuerySchema);
const reportPipe = new ZodValidationPipe(financeReportQuerySchema);

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @RequirePermission(P.paymentRead)
  @Get()
  list(@Query(listPipe) query: PaymentListQuery) {
    return this.payments.list(query);
  }

  @RequirePermission(P.paymentRead)
  @Get('export')
  async export(@Query(listPipe) query: PaymentListQuery, @Res() res: Response): Promise<void> {
    const rows = await this.payments.exportRows(query);
    await sendXlsx(
      res,
      'paiements',
      'Paiements',
      [
        { header: 'Reçu', width: 18, value: (r) => r.reference },
        { header: 'Date', width: 12, value: (r) => r.paidOn },
        { header: 'Étudiant', width: 28, value: (r) => r.studentName },
        { header: 'Matricule', width: 14, value: (r) => r.matricule },
        { header: 'Mode', width: 16, value: (r) => r.methodLabel },
        { header: 'Canal', width: 10, value: (r) => PAYMENT_CHANNEL_LABELS[r.channel] },
        { header: 'Référence externe', width: 20, value: (r) => r.externalReference ?? '' },
        { header: 'Montant (FCFA)', width: 14, value: (r) => r.amount },
        { header: 'Affecté (FCFA)', width: 14, value: (r) => r.allocatedAmount },
        { header: 'Trop-perçu (FCFA)', width: 15, value: (r) => r.credit },
        { header: 'Statut', width: 12, value: (r) => PAYMENT_STATUS_LABELS[r.status] },
        { header: 'Encaissé par', width: 22, value: (r) => r.receivedBy ?? '' },
      ],
      rows,
    );
  }

  @RequirePermission(P.paymentRead)
  @Get('export.pdf')
  async exportPdf(@Query(listPipe) query: PaymentListQuery, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.payments.exportPdf(query));
  }

  @RequirePermission(P.paymentCreate)
  @Post()
  create(@Body(new ZodValidationPipe(paymentSchema)) body: PaymentInput) {
    return this.payments.create(body);
  }

  @RequirePermission(P.paymentRead)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.payments.get(id);
  }

  @RequirePermission(P.paymentRead)
  @Get(':id/receipt')
  async receipt(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.payments.receipt(id), 'inline');
  }

  @RequirePermission(P.paymentCancel)
  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelPaymentSchema)) body: CancelPaymentInput,
  ) {
    return this.payments.cancel(id, body);
  }

  @RequirePermission(P.paymentCreate)
  @HttpCode(HttpStatus.OK)
  @Post(':id/allocations')
  allocate(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(allocateCreditSchema)) body: AllocateCreditInput,
  ) {
    return this.payments.allocateCredit(id, body);
  }
}

@Controller('finance/payment-methods')
export class PaymentMethodsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly online: OnlinePaymentsService,
  ) {}

  @RequirePermission(P.paymentRead)
  @Get()
  list() {
    return this.payments.methods();
  }

  @RequirePermission(P.structures)
  @Post()
  create(@Body(new ZodValidationPipe(paymentMethodSchema)) body: PaymentMethodInput) {
    return this.payments.createMethod(body);
  }

  @RequirePermission(P.structures)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(paymentMethodSchema)) body: PaymentMethodInput,
  ) {
    return this.payments.updateMethod(id, body);
  }

  @RequirePermission(P.read)
  @Get('providers')
  providers() {
    return this.online.statuses();
  }
}

@Controller('refunds')
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @RequirePermission(P.refundRequest)
  @Get()
  list(@Query(new ZodValidationPipe(refundListQuerySchema)) query: RefundListQuery) {
    return this.refunds.list(query);
  }

  @RequirePermission(P.refundRequest)
  @Post()
  request(@Body(new ZodValidationPipe(refundSchema)) body: RefundInput) {
    return this.refunds.request(body);
  }

  @RequirePermission(P.refundRequest)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.refunds.get(id);
  }

  @RequirePermission(P.refundApprove)
  @HttpCode(HttpStatus.OK)
  @Post(':id/approve')
  approve(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(refundDecisionSchema)) body: RefundDecisionInput,
  ) {
    return this.refunds.approve(id, body);
  }

  @RequirePermission(P.refundApprove)
  @HttpCode(HttpStatus.OK)
  @Post(':id/reject')
  reject(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(refundRejectSchema)) body: RefundRejectInput,
  ) {
    return this.refunds.reject(id, body);
  }

  @RequirePermission(P.refundRequest)
  @HttpCode(HttpStatus.OK)
  @Post(':id/pay')
  pay(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(refundPaySchema)) body: RefundPayInput,
  ) {
    return this.refunds.pay(id, body);
  }

  @RequirePermission(P.refundRequest)
  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(refundRejectSchema)) body: RefundRejectInput,
  ) {
    return this.refunds.cancel(id, body);
  }
}

@Controller('cash')
export class CashController {
  constructor(private readonly cash: CashService) {}

  @RequirePermission(P.cashOperate)
  @Get('registers')
  registers() {
    return this.cash.registers();
  }

  @RequirePermission(P.cashSupervise)
  @Post('registers')
  createRegister(@Body(new ZodValidationPipe(cashRegisterSchema)) body: CashRegisterInput) {
    return this.cash.createRegister(body);
  }

  @RequirePermission(P.cashSupervise)
  @Patch('registers/:id')
  updateRegister(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cashRegisterSchema)) body: CashRegisterInput,
  ) {
    return this.cash.updateRegister(id, body);
  }

  @RequirePermission(P.cashSupervise)
  @Get('registers/all')
  registersForSupervision() {
    return this.cash.registers();
  }

  @RequirePermission(P.cashOperate)
  @Get('sessions/current')
  current() {
    return this.cash.current();
  }

  @RequirePermission(P.cashSupervise)
  @Get('sessions')
  sessions(@Query(new ZodValidationPipe(cashSessionListQuerySchema)) query: CashSessionListQuery) {
    return this.cash.sessions(query);
  }

  @RequirePermission(P.cashOperate)
  @Get('sessions/mine')
  mine(@Query(new ZodValidationPipe(cashSessionListQuerySchema)) query: CashSessionListQuery) {
    return this.cash.sessions(query);
  }

  @RequirePermission(P.cashOperate)
  @Post('sessions')
  open(@Body(new ZodValidationPipe(openCashSessionSchema)) body: OpenCashSessionInput) {
    return this.cash.open(body);
  }

  @RequirePermission(P.cashOperate)
  @Get('sessions/:id')
  get(@Param('id', idPipe) id: string) {
    return this.cash.get(id);
  }

  @RequirePermission(P.cashOperate)
  @Post('sessions/:id/expenses')
  expense(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cashExpenseSchema)) body: CashExpenseInput,
  ) {
    return this.cash.expense(id, body);
  }

  @RequirePermission(P.cashOperate)
  @HttpCode(HttpStatus.OK)
  @Post('sessions/:id/close')
  close(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(closeCashSessionSchema)) body: CloseCashSessionInput,
  ) {
    return this.cash.close(id, body);
  }

  @RequirePermission(P.cashOperate)
  @Get('sessions/:id/journal.pdf')
  async journal(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.cash.journal(id), 'inline');
  }
}

/** Journaux de caisse en supervision (sans droit d'encaisser). */
@Controller('cash/supervision')
export class CashSupervisionController {
  constructor(private readonly cash: CashService) {}

  @RequirePermission(P.cashSupervise)
  @Get('sessions/:id')
  get(@Param('id', idPipe) id: string) {
    return this.cash.get(id);
  }

  @RequirePermission(P.cashSupervise)
  @Get('sessions/:id/journal.pdf')
  async journal(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.cash.journal(id), 'inline');
  }
}

@Controller('finance')
export class DebtsController {
  constructor(
    private readonly debts: DebtsService,
    private readonly reports: FinanceReportsService,
  ) {}

  @RequirePermission(P.debtRead)
  @Get('debtors')
  debtors(@Query(debtorPipe) query: DebtorListQuery) {
    return this.debts.debtors(query);
  }

  @RequirePermission(P.debtRead)
  @Get('debtors/export')
  async exportDebtors(
    @Query(debtorPipe) query: DebtorListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const rows = await this.debts.exportDebtors(query);
    await sendXlsx(
      res,
      'impayes',
      'Impayés',
      [
        { header: 'Étudiant', width: 28, value: (r) => r.studentName },
        { header: 'Matricule', width: 14, value: (r) => r.matricule },
        { header: 'Formation', width: 26, value: (r) => r.programName ?? '' },
        { header: 'Factures', width: 9, value: (r) => r.invoices },
        { header: 'Reste dû (FCFA)', width: 15, value: (r) => r.balance },
        { header: 'Échu impayé (FCFA)', width: 16, value: (r) => r.overdueAmount },
        { header: 'Plus ancienne échéance', width: 18, value: (r) => r.oldestDueDate ?? '' },
        { header: 'Jours de retard', width: 12, value: (r) => r.daysLate },
        { header: 'Relances', width: 9, value: (r) => r.reminders },
      ],
      rows,
    );
  }

  @RequirePermission(P.debtRead)
  @Get('reminders')
  reminders(@Query(new ZodValidationPipe(reminderListQuerySchema)) query: ReminderListQuery) {
    return this.debts.reminders(query);
  }

  @RequirePermission(P.reminderSend)
  @HttpCode(HttpStatus.OK)
  @Post('reminders')
  remind(@Body(new ZodValidationPipe(reminderSchema)) body: ReminderInput) {
    return this.debts.sendManual(body);
  }

  @RequirePermission(P.reportRead)
  @Get('reports/summary')
  summary(@Query(reportPipe) query: FinanceReportQuery) {
    return this.reports.summary(query);
  }

  @RequirePermission(P.reportRead)
  @Get('reports/summary/export')
  async exportSummary(
    @Query(reportPipe) query: FinanceReportQuery,
    @Res() res: Response,
  ): Promise<void> {
    const r = await this.reports.summary(query);
    await sendXlsx(
      res,
      'situation-financiere',
      'Par formation',
      [
        { header: 'Formation', width: 32, value: (p) => p.programName },
        { header: 'Facturé net (FCFA)', width: 16, value: (p) => p.invoiced },
        { header: 'Réglé (FCFA)', width: 14, value: (p) => p.paid },
        { header: 'Reste dû (FCFA)', width: 15, value: (p) => p.outstanding },
      ],
      r.byProgram,
    );
  }

  @RequirePermission(P.reportRead)
  @Get('reports/summary.pdf')
  async summaryPdf(
    @Query(reportPipe) query: FinanceReportQuery,
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.reports.pdf(query));
  }
}

@Controller()
export class OnlinePaymentsController {
  constructor(private readonly online: OnlinePaymentsService) {}

  @RequirePermission(P.payOnline)
  @Post('invoices/:id/pay-online')
  start(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(payOnlineSchema)) body: PayOnlineInput,
  ) {
    return this.online.start(id, body);
  }

  @RequirePermission(P.paymentRead)
  @Get('payment-intents/:id')
  intent(@Param('id', idPipe) id: string) {
    return this.online.get(id);
  }

  /** Notifications des opérateurs : sans session, authentifiées par leur signature (corps brut). */
  @Public()
  @RateLimit(120, 60)
  @HttpCode(HttpStatus.OK)
  @Post('public/payments/webhooks/:provider')
  webhook(
    @Param('provider', new ZodValidationPipe(z.string().max(32))) provider: string,
    @Req() req: Request & { rawBody?: Buffer },
  ) {
    return this.online.webhook(provider, req.rawBody, req.headers);
  }
}

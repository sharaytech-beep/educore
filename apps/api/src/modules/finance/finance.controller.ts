import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  INVOICE_KIND_LABELS,
  INVOICE_STATUS_LABELS,
  cancelInvoiceSchema,
  creditNoteSchema,
  discountDecisionSchema,
  discountListQuerySchema,
  discountRejectSchema,
  discountSchema,
  feeStructureListQuerySchema,
  feeStructureSchema,
  feeTypeSchema,
  financeSettingsSchema,
  invoiceFromStructureSchema,
  invoiceListQuerySchema,
  invoiceSchema,
  thirdPartySchema,
  updateInvoiceSchema,
  uuidSchema,
  type CancelInvoiceInput,
  type CreditNoteInput,
  type DiscountDecisionInput,
  type DiscountInput,
  type DiscountListQuery,
  type DiscountRejectInput,
  type FeeStructureInput,
  type FeeStructureListQuery,
  type FeeTypeInput,
  type FinanceSettingsInput,
  type InvoiceFromStructureInput,
  type InvoiceInput,
  type InvoiceListQuery,
  type ThirdPartyInput,
  type UpdateInvoiceInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { sendXlsx } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { DiscountsService } from './discounts.service';
import { FinanceSetupService } from './finance-setup.service';
import { FinancePermissions as P } from './finance.permissions';
import { InvoicesService } from './invoices.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const listPipe = new ZodValidationPipe(invoiceListQuerySchema);
const feeTypeUpdatePipe = new ZodValidationPipe(
  feeTypeSchema.extend({ archived: z.boolean().optional() }),
);

@Controller('finance')
export class FinanceSetupController {
  constructor(private readonly setup: FinanceSetupService) {}

  @RequirePermission(P.read)
  @Get('settings')
  settings() {
    return this.setup.settings();
  }

  @RequirePermission(P.structures)
  @Put('settings')
  updateSettings(@Body(new ZodValidationPipe(financeSettingsSchema)) body: FinanceSettingsInput) {
    return this.setup.updateSettings(body);
  }

  @RequirePermission(P.read)
  @Get('fee-types')
  feeTypes() {
    return this.setup.feeTypes();
  }

  @RequirePermission(P.structures)
  @Post('fee-types')
  createFeeType(@Body(new ZodValidationPipe(feeTypeSchema)) body: FeeTypeInput) {
    return this.setup.createFeeType(body);
  }

  @RequirePermission(P.structures)
  @Patch('fee-types/:id')
  updateFeeType(
    @Param('id', idPipe) id: string,
    @Body(feeTypeUpdatePipe) body: FeeTypeInput & { archived?: boolean },
  ) {
    return this.setup.updateFeeType(id, body);
  }

  @RequirePermission(P.create)
  @Get('fee-structures')
  structures(
    @Query(new ZodValidationPipe(feeStructureListQuerySchema)) query: FeeStructureListQuery,
  ) {
    return this.setup.structures(query);
  }

  @RequirePermission(P.structures)
  @Post('fee-structures')
  createStructure(@Body(new ZodValidationPipe(feeStructureSchema)) body: FeeStructureInput) {
    return this.setup.createStructure(body);
  }

  @RequirePermission(P.create)
  @Get('fee-structures/:id')
  structure(@Param('id', idPipe) id: string) {
    return this.setup.structure(id);
  }

  @RequirePermission(P.structures)
  @Put('fee-structures/:id')
  updateStructure(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(feeStructureSchema)) body: FeeStructureInput,
  ) {
    return this.setup.updateStructure(id, body);
  }

  @RequirePermission(P.structures)
  @Delete('fee-structures/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeStructure(@Param('id', idPipe) id: string) {
    return this.setup.removeStructure(id);
  }

  @RequirePermission(P.create)
  @Get('third-parties')
  thirdParties() {
    return this.setup.thirdParties();
  }

  @RequirePermission(P.create)
  @Post('third-parties')
  createThirdParty(@Body(new ZodValidationPipe(thirdPartySchema)) body: ThirdPartyInput) {
    return this.setup.createThirdParty(body);
  }

  @RequirePermission(P.create)
  @Put('third-parties/:id')
  updateThirdParty(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(thirdPartySchema)) body: ThirdPartyInput,
  ) {
    return this.setup.updateThirdParty(id, body);
  }
}

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(listPipe) query: InvoiceListQuery) {
    return this.invoices.list(query);
  }

  @RequirePermission(P.create)
  @Get('export')
  async export(@Query(listPipe) query: InvoiceListQuery, @Res() res: Response): Promise<void> {
    const rows = await this.invoices.exportRows(query);
    await sendXlsx(
      res,
      'factures',
      'Factures',
      [
        { header: 'Numéro', width: 18, value: (r) => r.number ?? 'Brouillon' },
        { header: 'Type', width: 10, value: (r) => INVOICE_KIND_LABELS[r.kind] },
        { header: 'Date', width: 12, value: (r) => r.issueDate ?? '' },
        { header: 'Étudiant', width: 28, value: (r) => r.studentName },
        { header: 'Matricule', width: 14, value: (r) => r.matricule },
        { header: 'Payeur', width: 24, value: (r) => r.thirdPartyName ?? 'Étudiant' },
        { header: 'Objet', width: 30, value: (r) => r.label ?? '' },
        { header: 'Total (FCFA)', width: 14, value: (r) => r.total },
        { header: 'Avoirs (FCFA)', width: 14, value: (r) => r.creditedAmount },
        { header: 'Payé (FCFA)', width: 14, value: (r) => r.paidAmount },
        { header: 'Reste dû (FCFA)', width: 15, value: (r) => r.balance },
        { header: 'Prochaine échéance', width: 16, value: (r) => r.nextDueDate ?? '' },
        { header: 'Statut', width: 18, value: (r) => INVOICE_STATUS_LABELS[r.status] },
      ],
      rows,
    );
  }

  @RequirePermission(P.create)
  @Get('export.pdf')
  async exportPdf(@Query(listPipe) query: InvoiceListQuery, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.invoices.exportPdf(query));
  }

  @RequirePermission(P.create)
  @Post()
  create(@Body(new ZodValidationPipe(invoiceSchema)) body: InvoiceInput) {
    return this.invoices.create(body);
  }

  @RequirePermission(P.create)
  @Post('from-structure')
  fromStructure(
    @Body(new ZodValidationPipe(invoiceFromStructureSchema)) body: InvoiceFromStructureInput,
  ) {
    return this.invoices.fromStructure(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.invoices.get(id);
  }

  @RequirePermission(P.read)
  @Get(':id/pdf')
  async pdf(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.invoices.pdf(id));
  }

  @RequirePermission(P.create)
  @Put(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateInvoiceSchema)) body: UpdateInvoiceInput,
  ) {
    return this.invoices.update(id, body);
  }

  @RequirePermission(P.create)
  @Post(':id/issue')
  @HttpCode(HttpStatus.OK)
  issue(@Param('id', idPipe) id: string) {
    return this.invoices.issue(id);
  }

  @RequirePermission(P.cancel)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelInvoiceSchema)) body: CancelInvoiceInput,
  ) {
    return this.invoices.cancel(id, body);
  }

  @RequirePermission(P.cancel)
  @Post(':id/credit-notes')
  creditNote(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(creditNoteSchema)) body: CreditNoteInput,
  ) {
    return this.invoices.creditNote(id, body);
  }
}

@Controller('discounts')
export class DiscountsController {
  constructor(private readonly discounts: DiscountsService) {}

  @RequirePermission(P.discountRequest)
  @Get()
  list(@Query(new ZodValidationPipe(discountListQuerySchema)) query: DiscountListQuery) {
    return this.discounts.list(query);
  }

  @RequirePermission(P.discountRequest)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 12 } }),
  )
  request(
    @Body(new ZodValidationPipe(discountSchema)) body: DiscountInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.discounts.request(body, file);
  }

  @RequirePermission(P.discountRequest)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.discounts.get(id);
  }

  @RequirePermission(P.discountRequest)
  @Get(':id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.discounts.file(id), 'no-store');
  }

  @RequirePermission(P.discountApprove)
  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(discountDecisionSchema)) body: DiscountDecisionInput,
  ) {
    return this.discounts.approve(id, body);
  }

  @RequirePermission(P.discountApprove)
  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(discountRejectSchema)) body: DiscountRejectInput,
  ) {
    return this.discounts.reject(id, body);
  }

  @RequirePermission(P.discountRequest)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(discountRejectSchema)) body: DiscountRejectInput,
  ) {
    return this.discounts.cancel(id, body);
  }
}

@Controller('students')
export class StudentFinanceController {
  constructor(private readonly invoices: InvoicesService) {}

  @RequirePermission(P.read)
  @Get(':id/finances')
  finances(@Param('id', idPipe) id: string) {
    return this.invoices.studentFinances(id);
  }
}

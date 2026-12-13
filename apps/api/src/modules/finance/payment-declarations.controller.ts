import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  approveDeclarationSchema,
  paymentDeclarationListQuerySchema,
  paymentDeclarationSchema,
  rejectDeclarationSchema,
  uuidSchema,
  type ApproveDeclarationInput,
  type PaymentDeclarationInput,
  type PaymentDeclarationListQuery,
  type RejectDeclarationInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { FinancePermissions as P } from './finance.permissions';
import { PaymentDeclarationsService } from './payment-declarations.service';

const idPipe = new ZodValidationPipe(uuidSchema);

/**
 * Paiements Mobile Money déclarés avec capture d'écran (D-91). Déclaration : étudiant ou tuteur
 * (finance.payment.pay_online, sur ses factures) ; lecture : service financier, ou l'étudiant pour les siennes ;
 * validation et refus : finance.payment.create.
 */
@Controller()
export class PaymentDeclarationsController {
  constructor(private readonly declarations: PaymentDeclarationsService) {}

  @RequirePermission(P.payOnline)
  @Get('payment-declarations/methods')
  methods() {
    return this.declarations.methods();
  }

  @RequirePermission(P.payOnline)
  @Post('invoices/:id/payment-declarations')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 12 * 1024 * 1024, files: 1, fields: 8 } }),
  )
  submit(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(paymentDeclarationSchema)) body: PaymentDeclarationInput,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.declarations.submit(id, body, file);
  }

  @RequirePermission(P.paymentRead)
  @Get('payment-declarations')
  list(
    @Query(new ZodValidationPipe(paymentDeclarationListQuerySchema))
    query: PaymentDeclarationListQuery,
  ) {
    return this.declarations.list(query);
  }

  @RequirePermission(P.paymentRead)
  @Get('payment-declarations/:id')
  get(@Param('id', idPipe) id: string) {
    return this.declarations.get(id);
  }

  @RequirePermission(P.paymentRead)
  @Get('payment-declarations/:id/proof')
  async proof(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.declarations.file(id), 'no-store');
  }

  @RequirePermission(P.paymentCreate)
  @Post('payment-declarations/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(approveDeclarationSchema)) body: ApproveDeclarationInput,
  ) {
    return this.declarations.approve(id, body);
  }

  @RequirePermission(P.paymentCreate)
  @Post('payment-declarations/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(rejectDeclarationSchema)) body: RejectDeclarationInput,
  ) {
    return this.declarations.reject(id, body.reason);
  }
}

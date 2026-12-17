import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import {
  cardBatchSchema,
  studentCardSchema,
  createDocumentRequestSchema,
  documentRequestListQuerySchema,
  generatedDocumentListQuerySchema,
  issueStudentDocumentSchema,
  revokeDocumentSchema,
  reviewDocumentRequestSchema,
  uuidSchema,
  type CardBatchInput,
  type StudentCardInput,
  type CreateDocumentRequestInput,
  type DocumentRequestListQuery,
  type GeneratedDocumentListQuery,
  type IssueStudentDocumentInput,
  type ReviewDocumentRequestInput,
  type RevokeDocumentInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { currentContext } from '../../core/context/request-context';
import { ApiException } from '../../core/errors/api-exception';
import { sendPdf } from '../../core/export/pdf';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DocumentsPermissions as P } from '../documents/documents.permissions';
import { DocumentRegistryService } from '../documents/registry.service';
import { StudentDocumentsService } from './student-documents.service';

const idPipe = new ZodValidationPipe(uuidSchema);

/** Registre des documents émis : consultation (portée des dossiers), téléchargement, révocation. */
@Controller('documents')
export class DocumentsRegistryController {
  constructor(
    private readonly service: StudentDocumentsService,
    private readonly registry: DocumentRegistryService,
  ) {}

  @RequirePermission(P.read)
  @Get()
  list(
    @Query(new ZodValidationPipe(generatedDocumentListQuerySchema))
    query: GeneratedDocumentListQuery,
  ) {
    return this.service.listDocuments(query);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.service.getDocument(id);
  }

  @RequirePermission(P.read)
  @Get(':id/file')
  async file(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    const file = await this.service.documentFile(id);
    sendPdf(res, file, 'inline');
  }

  @RequirePermission(P.revoke)
  @Post(':id/revoke')
  revoke(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(revokeDocumentSchema)) body: RevokeDocumentInput,
  ) {
    return this.registry.revoke(id, body.reason);
  }
}

/** Émission directe depuis la fiche étudiant, et cartes d'une classe. */
@Controller()
export class StudentDocumentsController {
  constructor(private readonly service: StudentDocumentsService) {}

  @RequirePermission(P.generate)
  @Post('students/:id/issued-documents')
  issue(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(issueStudentDocumentSchema)) body: IssueStudentDocumentInput,
  ) {
    // La carte relève en plus de sa permission dédiée.
    if (body.templateKey === 'students.card' && !currentContext().permissions?.has(P.cards)) {
      throw new ApiException(403, 'FORBIDDEN', 'Vous n’avez pas le droit de générer des cartes.');
    }
    return this.service.issue(id, body);
  }

  @RequirePermission(P.cards)
  @Post('students/:id/card')
  card(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(studentCardSchema)) body: StudentCardInput,
  ) {
    return this.service.issue(
      id,
      { templateKey: 'students.card', purpose: null },
      null,
      body.classId ?? null,
    );
  }

  /** Planche A4 des cartes d'une classe (chaque carte est émise et vérifiable). */
  @RequirePermission(P.cards)
  @Post('cards/batch')
  async batch(
    @Body(new ZodValidationPipe(cardBatchSchema)) body: CardBatchInput,
    @Res() res: Response,
  ): Promise<void> {
    const sheet = await this.service.classCards(body.classId);
    res.setHeader('X-Cards-Count', String(sheet.count));
    sendPdf(res, sheet, 'attachment');
  }
}

/** Demandes de documents : un étudiant ou un agent demande, la scolarité valide ou refuse. */
@Controller('document-requests')
export class DocumentRequestsController {
  constructor(private readonly service: StudentDocumentsService) {}

  @RequirePermission(P.request)
  @Get()
  list(
    @Query(new ZodValidationPipe(documentRequestListQuerySchema)) query: DocumentRequestListQuery,
  ) {
    return this.service.listRequests(query);
  }

  @RequirePermission(P.request)
  @Post()
  create(
    @Body(new ZodValidationPipe(createDocumentRequestSchema)) body: CreateDocumentRequestInput,
  ) {
    return this.service.createRequest(body);
  }

  @RequirePermission(P.approveRequest)
  @Post(':id/review')
  review(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reviewDocumentRequestSchema)) body: ReviewDocumentRequestInput,
  ) {
    return this.service.review(id, body);
  }

  @RequirePermission(P.request)
  @Post(':id/cancel')
  cancel(@Param('id', idPipe) id: string) {
    return this.service.cancel(id);
  }
}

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
  ENROLLMENT_TYPE_LABELS,
  STUDENT_STATUS_LABELS,
  bulkReenrollSchema,
  cancelEnrollmentSchema,
  changeStudentStatusSchema,
  createStudentSchema,
  duplicateQuerySchema,
  enrollmentInputSchema,
  guardianLinkSchema,
  importModeSchema,
  reviewStudentDocumentSchema,
  studentDocumentFieldsSchema,
  studentListQuerySchema,
  updateEnrollmentSchema,
  updateGuardianLinkSchema,
  updateStudentSchema,
  openStudentAccountSchema,
  openStudentAccountsSchema,
  uuidSchema,
  type BulkReenrollInput,
  type ChangeStudentStatusInput,
  type CreateStudentInput,
  type DuplicateQuery,
  type EnrollmentInput,
  type GuardianLinkInput,
  type OpenStudentAccountInput,
  type OpenStudentAccountsInput,
  type ReviewStudentDocumentInput,
  type StudentListQuery,
  type UpdateEnrollmentInput,
  type UpdateGuardianLinkInput,
  type UpdateStudentInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import { sendXlsx } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { sendFile } from '../institution/file-response';
import { EnrollmentsService } from './enrollments.service';
import { StudentsImportService } from './students.import';
import { StudentsPermissions as P } from './students.permissions';
import { StudentsService } from './students.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const yearPipe = new ZodValidationPipe(z.object({ academicYearId: uuidSchema }));
const listPipe = new ZodValidationPipe(studentListQuerySchema);
const upload = (maxMb: number) =>
  FileInterceptor('file', { limits: { fileSize: maxMb * 1024 * 1024, files: 1, fields: 5 } });
const frDate = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '');

@Controller('students')
export class StudentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly enrollments: EnrollmentsService,
    private readonly importer: StudentsImportService,
  ) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(listPipe) query: StudentListQuery) {
    return this.students.list(query);
  }

  /** Effectifs par classe d'une année (écran « Filières et classes »), dans la portée de l'utilisateur. */
  @RequirePermission(P.read)
  @Get('class-counts')
  classCounts(@Query(yearPipe) query: { academicYearId: string }) {
    return this.students.classCounts(query.academicYearId);
  }

  @RequirePermission(P.export)
  @Get('export')
  async export(@Query(listPipe) query: StudentListQuery, @Res() res: Response): Promise<void> {
    const rows = await this.students.exportRows(query);
    await sendXlsx(
      res,
      'etudiants',
      'Étudiants',
      [
        { header: 'Matricule', width: 16, value: (s) => s.matricule },
        { header: 'Nom', width: 22, value: (s) => s.lastName },
        { header: 'Prénom(s)', width: 24, value: (s) => s.firstName },
        { header: 'Sexe', width: 8, value: (s) => s.sex ?? '' },
        { header: 'Date de naissance', width: 16, value: (s) => frDate(s.birthDate) },
        { header: 'Téléphone', width: 18, value: (s) => s.phone ?? '' },
        { header: 'E-mail', width: 30, value: (s) => s.email ?? '' },
        { header: 'Année', width: 12, value: (s) => s.enrollment?.academicYearName ?? '' },
        { header: 'Formation', width: 30, value: (s) => s.enrollment?.programName ?? '' },
        { header: 'Niveau', width: 14, value: (s) => s.enrollment?.levelName ?? '' },
        {
          header: 'Classe',
          width: 20,
          value: (s) => (s.enrollment ? (s.enrollment.className ?? 'À affecter') : ''),
        },
        {
          header: 'Inscription',
          width: 22,
          value: (s) => (s.enrollment ? ENROLLMENT_TYPE_LABELS[s.enrollment.type] : ''),
        },
        { header: 'Statut', width: 14, value: (s) => STUDENT_STATUS_LABELS[s.status] },
      ],
      rows,
    );
  }

  @RequirePermission(P.export)
  @Get('export.pdf')
  async exportPdf(@Query(listPipe) query: StudentListQuery, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.students.exportPdf(query));
  }

  /** Envoi groupé des invitations : bilan pour la liste filtrée. */
  @RequirePermission(P.update)
  @Get('accounts/preview')
  accountsPreview(@Query(listPipe) query: StudentListQuery) {
    return this.students.accountsPreview(query);
  }

  /** Envoi groupé des invitations : un lot de 20 dossiers au plus. */
  @RequirePermission(P.update)
  @Post('accounts')
  @HttpCode(HttpStatus.OK)
  openAccounts(
    @Body(new ZodValidationPipe(openStudentAccountsSchema)) body: OpenStudentAccountsInput,
  ) {
    return this.students.openAccounts(body);
  }

  @RequirePermission(P.create)
  @Get('duplicates')
  duplicates(@Query(new ZodValidationPipe(duplicateQuerySchema)) query: DuplicateQuery) {
    return this.students.duplicates(query);
  }

  @RequirePermission(P.import)
  @Get('import/template')
  async importTemplate(@Res() res: Response): Promise<void> {
    const buffer = await this.importer.template();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="modele-import-etudiants.xlsx"');
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  @RequirePermission(P.import)
  @Post('import/preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(upload(5))
  importPreview(
    @UploadedFile() file: UploadedImage | undefined,
    @Body(new ZodValidationPipe(importModeSchema)) body: z.infer<typeof importModeSchema>,
  ) {
    return this.importer.preview(file, body.academicYearId, body.classId);
  }

  @RequirePermission(P.import)
  @Post('import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(upload(5))
  import(
    @UploadedFile() file: UploadedImage | undefined,
    @Body(new ZodValidationPipe(importModeSchema)) body: z.infer<typeof importModeSchema>,
  ) {
    return this.importer.commit(file, body.mode, body.academicYearId, body.classId);
  }

  @RequirePermission(P.create)
  @Post()
  create(@Body(new ZodValidationPipe(createStudentSchema)) body: CreateStudentInput) {
    return this.students.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.students.get(id);
  }

  @RequirePermission(P.update)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateStudentSchema)) body: UpdateStudentInput,
  ) {
    return this.students.update(id, body);
  }

  /** Espace étudiant : compte relié tout de suite (membre existant) ou invitation par e-mail. */
  @RequirePermission(P.update)
  @Post(':id/account')
  @HttpCode(HttpStatus.OK)
  openAccount(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(openStudentAccountSchema)) body: OpenStudentAccountInput,
  ) {
    return this.students.openAccount(id, body);
  }

  /** Ferme l'espace étudiant : le compte n'est plus relié au dossier (il n'est pas supprimé). */
  @RequirePermission(P.update)
  @Delete(':id/account')
  closeAccount(@Param('id', idPipe) id: string) {
    return this.students.closeAccount(id);
  }

  @RequirePermission(P.changeStatus)
  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  changeStatus(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(changeStudentStatusSchema)) body: ChangeStudentStatusInput,
  ) {
    return this.students.changeStatus(id, body);
  }

  @RequirePermission(P.read)
  @Get(':id/photo')
  async photo(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendFile(res, await this.students.photo(id), 'private');
  }

  @RequirePermission(P.update)
  @Put(':id/photo')
  @UseInterceptors(upload(5))
  setPhoto(@Param('id', idPipe) id: string, @UploadedFile() file: UploadedImage | undefined) {
    return this.students.setPhoto(id, file);
  }

  @RequirePermission(P.enroll)
  @Post(':id/enrollments')
  async enroll(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(enrollmentInputSchema)) body: EnrollmentInput,
  ) {
    await this.students.get(id);
    await this.enrollments.enroll(id, body);
    return this.students.get(id);
  }

  @RequirePermission(P.guardians)
  @Post(':id/guardians')
  linkGuardian(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(guardianLinkSchema)) body: GuardianLinkInput,
  ) {
    return this.students.linkGuardian(id, body);
  }

  @RequirePermission(P.update)
  @Post(':id/documents')
  @UseInterceptors(upload(20))
  addDocument(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(studentDocumentFieldsSchema))
    body: z.infer<typeof studentDocumentFieldsSchema>,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.students.addDocument(id, body, file);
  }

  @RequirePermission(P.read)
  @Get(':id/documents/:documentId/file')
  async documentFile(
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.students.documentFile(id, documentId), 'no-store');
  }

  @RequirePermission(P.validateDocument)
  @Post(':id/documents/:documentId/review')
  @HttpCode(HttpStatus.OK)
  reviewDocument(
    @Param('id', idPipe) id: string,
    @Param('documentId', idPipe) documentId: string,
    @Body(new ZodValidationPipe(reviewStudentDocumentSchema)) body: ReviewStudentDocumentInput,
  ) {
    return this.students.reviewDocument(id, documentId, body);
  }

  @RequirePermission(P.update)
  @Delete(':id/documents/:documentId')
  removeDocument(@Param('id', idPipe) id: string, @Param('documentId', idPipe) documentId: string) {
    return this.students.removeDocument(id, documentId);
  }
}

@Controller('enrollments')
export class EnrollmentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly enrollments: EnrollmentsService,
  ) {}

  @RequirePermission(P.enroll)
  @Post('bulk-reenroll')
  @HttpCode(HttpStatus.OK)
  bulkReenroll(@Body(new ZodValidationPipe(bulkReenrollSchema)) body: BulkReenrollInput) {
    return this.enrollments.bulkReenroll(body);
  }

  @RequirePermission(P.updateEnrollment)
  @Patch(':id')
  async update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateEnrollmentSchema)) body: UpdateEnrollmentInput,
  ) {
    await this.students.get(await this.enrollments.studentOf(id));
    return this.students.get(await this.enrollments.update(id, body));
  }

  @RequirePermission(P.updateEnrollment)
  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(cancelEnrollmentSchema)) body: { reason: string },
  ) {
    await this.students.get(await this.enrollments.studentOf(id));
    return this.students.get(await this.enrollments.cancel(id, body.reason));
  }
}

@Controller()
export class GuardiansController {
  constructor(private readonly students: StudentsService) {}

  @RequirePermission(P.guardians)
  @Get('guardians')
  search(
    @Query(new ZodValidationPipe(z.object({ q: z.string().trim().max(100).default('') })))
    query: {
      q: string;
    },
  ) {
    return this.students.searchGuardians(query.q);
  }

  @RequirePermission(P.guardians)
  @Patch('student-guardians/:id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateGuardianLinkSchema)) body: UpdateGuardianLinkInput,
  ) {
    return this.students.updateGuardianLink(id, body);
  }

  @RequirePermission(P.guardians)
  @Delete('student-guardians/:id')
  remove(@Param('id', idPipe) id: string) {
    return this.students.unlinkGuardian(id);
  }
}

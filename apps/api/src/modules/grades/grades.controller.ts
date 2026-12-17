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
import { z } from 'zod';
import {
  assessmentListQuerySchema,
  assessmentSchema,
  examPaperSchema,
  examSessionSchema,
  excludeCandidateSchema,
  gradeClaimListQuerySchema,
  gradeClaimSchema,
  gradeCorrectionListQuerySchema,
  gradeCorrectionSchema,
  gradeScaleSchema,
  respondGradeClaimSchema,
  reviewGradeCorrectionSchema,
  saveGradesSchema,
  studentGradesQuerySchema,
  subjectAveragesQuerySchema,
  unitMarksQuerySchema,
  updateAssessmentSchema,
  updateExamPaperSchema,
  uuidSchema,
  type AssessmentInput,
  type AssessmentListQuery,
  type ExamPaperInput,
  type ExamSessionInput,
  type ExcludeCandidateInput,
  type GradeClaimInput,
  type GradeClaimListQuery,
  type GradeCorrectionInput,
  type GradeCorrectionListQuery,
  type GradeScaleInput,
  type RespondGradeClaimInput,
  type ReviewGradeCorrectionInput,
  type SaveGradesInput,
  type StudentGradesQuery,
  type SubjectAveragesQuery,
  type UnitMarksQuery,
  type UpdateAssessmentInput,
  type UpdateExamPaperInput,
} from '@educore/validation';
import type { Response } from 'express';
import { RequirePermission } from '../../core/auth/decorators';
import { sendPdf } from '../../core/export/pdf';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { ExamsService } from './exams.service';
import { GradesImport } from './grades.import';
import { GradesPermissions as P } from './grades.permissions';
import { GradesService } from './grades.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const classQuery = new ZodValidationPipe(z.object({ classId: uuidSchema }));
const yearQuery = new ZodValidationPipe(z.object({ academicYearId: uuidSchema.optional() }));
const scaleUpdate = new ZodValidationPipe(
  z.object({ name: z.string().trim().min(1).max(60).optional(), archived: z.boolean().optional() }),
);

@Controller('grade-scales')
export class GradeScalesController {
  constructor(private readonly grades: GradesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query('includeArchived') includeArchived?: string) {
    return this.grades.listScales(includeArchived === 'true');
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(gradeScaleSchema)) body: GradeScaleInput) {
    return this.grades.createScale(body);
  }

  /** Renommer ou archiver (la structure d'un barème ne change plus après création, D-48). */
  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(scaleUpdate) body: { name?: string; archived?: boolean },
  ) {
    return this.grades.updateScale(id, body);
  }
}

@Controller('assessments')
export class AssessmentsController {
  constructor(
    private readonly grades: GradesService,
    private readonly importer: GradesImport,
  ) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(assessmentListQuerySchema)) query: AssessmentListQuery) {
    return this.grades.list(query);
  }

  /** Composantes de la règle de calcul applicable à la classe (cc, examen…). */
  @RequirePermission(P.read)
  @Get('components')
  components(@Query(classQuery) query: { classId: string }) {
    return this.grades.components(query.classId);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(assessmentSchema)) body: AssessmentInput) {
    return this.grades.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.grades.get(id);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateAssessmentSchema)) body: UpdateAssessmentInput,
  ) {
    return this.grades.update(id, body);
  }

  @RequirePermission(P.manage)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.grades.remove(id);
  }

  @RequirePermission(P.manage)
  @Post(':id/open')
  @HttpCode(HttpStatus.OK)
  open(@Param('id', idPipe) id: string) {
    return this.grades.transition(id, 'open');
  }

  @RequirePermission(P.manage)
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id', idPipe) id: string) {
    return this.grades.transition(id, 'closed');
  }

  @RequirePermission(P.validate)
  @Post(':id/validate')
  @HttpCode(HttpStatus.OK)
  validate(@Param('id', idPipe) id: string) {
    return this.grades.validate(id);
  }

  @RequirePermission(P.read)
  @Get(':id/sheet')
  sheet(@Param('id', idPipe) id: string) {
    return this.grades.sheet(id);
  }

  @RequirePermission(P.enter)
  @Put(':id/grades')
  save(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(saveGradesSchema)) body: SaveGradesInput,
  ) {
    return this.grades.saveGrades(id, body);
  }

  @RequirePermission(P.read)
  @Get(':id/grades/export')
  async export(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    const file = await this.importer.template(id);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${file.fileName}"`,
      'Cache-Control': 'no-store',
    });
    res.status(200).end(file.buffer);
  }

  @RequirePermission(P.enter)
  @Post(':id/grades/import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  import(@Param('id', idPipe) id: string, @UploadedFile() file: UploadedImage | undefined) {
    return this.importer.import(id, file);
  }
}

@Controller('subject-averages')
export class SubjectAveragesController {
  constructor(private readonly grades: GradesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(subjectAveragesQuerySchema)) query: SubjectAveragesQuery) {
    return this.grades.averages(query);
  }

  /** Recalcul à la demande (après une nouvelle version de la règle, par exemple). */
  @RequirePermission(P.validate)
  @Post('recompute')
  @HttpCode(HttpStatus.OK)
  async recompute(
    @Body(new ZodValidationPipe(subjectAveragesQuerySchema)) body: SubjectAveragesQuery,
  ) {
    return { students: await this.grades.recompute(body.classId, body.subjectId) };
  }
}

/** Notes des composantes d'UE (examen d'UE, rattrapage d'UE ; D-52). */
@Controller('unit-marks')
export class UnitMarksController {
  constructor(private readonly grades: GradesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(unitMarksQuerySchema)) query: UnitMarksQuery) {
    return this.grades.unitMarks(query);
  }

  @RequirePermission(P.validate)
  @Post('recompute')
  @HttpCode(HttpStatus.OK)
  async recompute(@Body(new ZodValidationPipe(unitMarksQuerySchema)) body: UnitMarksQuery) {
    return { students: await this.grades.recomputeUnit(body.classId, body.teachingUnitId) };
  }
}

@Controller('grade-corrections')
export class GradeCorrectionsController {
  constructor(private readonly grades: GradesService) {}

  @RequirePermission(P.read)
  @Get()
  list(
    @Query(new ZodValidationPipe(gradeCorrectionListQuerySchema)) query: GradeCorrectionListQuery,
  ) {
    return this.grades.listCorrections(query);
  }

  @RequirePermission(P.request)
  @Post()
  request(@Body(new ZodValidationPipe(gradeCorrectionSchema)) body: GradeCorrectionInput) {
    return this.grades.requestCorrection(body);
  }

  @RequirePermission(P.approve)
  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  review(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(reviewGradeCorrectionSchema)) body: ReviewGradeCorrectionInput,
  ) {
    return this.grades.reviewCorrection(id, body);
  }
}

/** Réclamations des étudiants sur leurs notes (D-108) : l'enseignant répond, la direction approuve la correction. */
@Controller('grade-claims')
export class GradeClaimsController {
  constructor(private readonly grades: GradesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(gradeClaimListQuerySchema)) query: GradeClaimListQuery) {
    return this.grades.listClaims(query);
  }

  @RequirePermission(P.read)
  @Post()
  create(@Body(new ZodValidationPipe(gradeClaimSchema)) body: GradeClaimInput) {
    return this.grades.createClaim(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.grades.claim(id);
  }

  @RequirePermission(P.request)
  @Post(':id/respond')
  @HttpCode(HttpStatus.OK)
  respond(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(respondGradeClaimSchema)) body: RespondGradeClaimInput,
  ) {
    return this.grades.respondClaim(id, body);
  }
}

@Controller('exam-sessions')
export class ExamSessionsController {
  constructor(private readonly exams: ExamsService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(yearQuery) query: { academicYearId?: string }) {
    return this.exams.list(query.academicYearId);
  }

  @RequirePermission(P.exams)
  @Post()
  create(@Body(new ZodValidationPipe(examSessionSchema)) body: ExamSessionInput) {
    return this.exams.create(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.exams.get(id);
  }

  @RequirePermission(P.exams)
  @Put(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(examSessionSchema)) body: ExamSessionInput,
  ) {
    return this.exams.update(id, body);
  }

  @RequirePermission(P.exams)
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id', idPipe) id: string) {
    return this.exams.close(id);
  }

  @RequirePermission(P.exams)
  @Post(':id/papers')
  addPaper(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(examPaperSchema)) body: ExamPaperInput,
  ) {
    return this.exams.addPaper(id, body);
  }

  @RequirePermission(P.exams)
  @Post(':id/candidates/generate')
  @HttpCode(HttpStatus.OK)
  generate(@Param('id', idPipe) id: string) {
    return this.exams.generateCandidates(id);
  }

  @RequirePermission(P.read)
  @Get(':id/candidates')
  candidates(
    @Param('id', idPipe) id: string,
    @Query(new ZodValidationPipe(z.object({ classId: uuidSchema.optional() })))
    query: { classId?: string },
  ) {
    return this.exams.candidates(id, query.classId);
  }

  @RequirePermission(P.exams)
  @Get(':id/convocations.pdf')
  async convocations(
    @Param('id', idPipe) id: string,
    @Query(new ZodValidationPipe(z.object({ candidateId: uuidSchema.optional() })))
    query: { candidateId?: string },
    @Res() res: Response,
  ): Promise<void> {
    sendPdf(res, await this.exams.convocations(id, query.candidateId));
  }
}

@Controller('exam-papers')
export class ExamPapersController {
  constructor(private readonly exams: ExamsService) {}

  @RequirePermission(P.exams)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateExamPaperSchema)) body: UpdateExamPaperInput,
  ) {
    return this.exams.updatePaper(id, body);
  }

  @RequirePermission(P.exams)
  @Get(':id/attendance-sheet.pdf')
  async sheet(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    sendPdf(res, await this.exams.attendanceSheet(id));
  }
}

@Controller('exam-candidates')
export class ExamCandidatesController {
  constructor(private readonly exams: ExamsService) {}

  @RequirePermission(P.exams)
  @Post(':id/exclude')
  @HttpCode(HttpStatus.OK)
  exclude(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(excludeCandidateSchema)) body: ExcludeCandidateInput,
  ) {
    return this.exams.setExcluded(id, body.reason);
  }

  @RequirePermission(P.exams)
  @Post(':id/include')
  @HttpCode(HttpStatus.OK)
  include(@Param('id', idPipe) id: string) {
    return this.exams.setExcluded(id, null);
  }
}

/** Onglet « Notes » de la fiche étudiant (portée du module 07 ; étudiant et parent : notes validées). */
@Controller('students')
export class StudentGradesController {
  constructor(private readonly grades: GradesService) {}

  @RequirePermission(P.read)
  @Get(':id/grades')
  get(
    @Param('id', idPipe) id: string,
    @Query(new ZodValidationPipe(studentGradesQuerySchema)) query: StudentGradesQuery,
  ) {
    return this.grades.studentGrades(id, query);
  }
}

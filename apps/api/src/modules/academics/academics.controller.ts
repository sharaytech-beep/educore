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
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  archivableListQuerySchema,
  classListQuerySchema,
  classSchema,
  COURSE_TYPE_LABELS,
  curriculumLabelsImportSchema,
  curriculumListQuerySchema,
  curriculumSchema,
  curriculumSubjectSchema,
  degreeSchema,
  duplicateCurriculumSchema,
  gradingRuleListQuerySchema,
  gradingRuleSchema,
  gradingSimulationSchema,
  levelSchema,
  programFormatSchema,
  programImportSchema,
  programListQuerySchema,
  programSetupSchema,
  programSchema,
  resolveGradingRuleQuerySchema,
  specializationSchema,
  subjectListQuerySchema,
  subjectSchema,
  teachingUnitSchema,
  updateClassSchema,
  updateCurriculumSchema,
  updateCurriculumSubjectSchema,
  updateDegreeSchema,
  updateLevelSchema,
  updateProgramSchema,
  updateSpecializationSchema,
  updateSubjectSchema,
  updateTeachingUnitSchema,
  uuidSchema,
  type ArchivableListQuery,
  type ClassInput,
  type ClassListQuery,
  type CurriculumInput,
  type CurriculumLabelsImportInput,
  type CurriculumListQuery,
  type CurriculumSubjectInput,
  type DegreeInput,
  type DuplicateCurriculumInput,
  type GradingRuleInput,
  type GradingRuleListQuery,
  type GradingSimulationInput,
  type LevelInput,
  type ProgramFormatInput,
  type ProgramImportInput,
  type ProgramInput,
  type ProgramSetupInput,
  type ProgramListQuery,
  type ResolveGradingRuleQuery,
  type SpecializationInput,
  type SubjectInput,
  type SubjectListQuery,
  type TeachingUnitInput,
  type UpdateClassInput,
  type UpdateCurriculumInput,
  type UpdateCurriculumSubjectInput,
  type UpdateDegreeInput,
  type UpdateLevelInput,
  type UpdateProgramInput,
  type UpdateSpecializationInput,
  type UpdateSubjectInput,
  type UpdateTeachingUnitInput,
} from '@educore/validation';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermission } from '../../core/auth/decorators';
import { ApiException } from '../../core/errors/api-exception';
import { MAX_EXPORT_ROWS, sendXlsx, sendXlsxBuffer } from '../../core/export/xlsx';
import type { UploadedImage } from '../../core/storage/storage.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { AcademicsPermissions as P } from './academics.permissions';
import { CurriculaService } from './curricula.service';
import { CurriculumLabelsService } from './curriculum-labels.service';
import { GradingRulesService } from './grading-rules.service';
import { ProgramSetupService } from './program-setup.service';
import { StructureService } from './structure.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const levelQuery = new ZodValidationPipe(z.object({ levelId: uuidSchema }));

@Controller('academics')
export class AcademicTreeController {
  constructor(private readonly structure: StructureService) {}

  /** Arborescence de navigation : diplômes → formations → niveaux (éléments actifs). */
  @RequirePermission(P.read)
  @Get('tree')
  tree() {
    return this.structure.tree();
  }
}

@Controller('degrees')
export class DegreesController {
  constructor(private readonly structure: StructureService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(archivableListQuerySchema)) query: ArchivableListQuery) {
    return this.structure.listDegrees(query);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.structure.getDegree(id);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(degreeSchema)) body: DegreeInput) {
    return this.structure.createDegree(body);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateDegreeSchema)) body: UpdateDegreeInput,
  ) {
    return this.structure.updateDegree(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.structure.archiveDegree(id, true);
  }

  @RequirePermission(P.manage)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.structure.archiveDegree(id, false);
  }
}

@Controller('programs')
export class ProgramsController {
  constructor(
    private readonly structure: StructureService,
    private readonly labels: CurriculumLabelsService,
    private readonly setup: ProgramSetupService,
  ) {}

  /** Filière complète en une fois : diplôme du type choisi, niveaux et classes de l'année (D-110). */
  @RequirePermission(P.manage)
  @Post('setup')
  setupProgram(@Body(new ZodValidationPipe(programSetupSchema)) body: ProgramSetupInput) {
    return this.setup.create(body);
  }

  @RequirePermission(P.manage)
  @Get('import/template')
  async importTemplate(@Res() res: Response): Promise<void> {
    sendXlsxBuffer(res, 'modele-filieres', await this.setup.template());
  }

  /** Import des filières : aperçu, puis enregistrement avec `apply=true` (D-110). */
  @RequirePermission(P.manage)
  @Post('import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2 } }),
  )
  importPrograms(
    @UploadedFile() file: UploadedImage | undefined,
    @Body(new ZodValidationPipe(programImportSchema)) body: ProgramImportInput,
  ) {
    return this.setup.import(file, body);
  }

  /** Nouveau type (licence, 10 mois…) d'une filière : diplôme, niveaux et nombre de bulletins suivent (D-110). */
  @RequirePermission(P.manage)
  @Post(':id/format')
  @HttpCode(HttpStatus.OK)
  changeFormat(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(programFormatSchema)) body: ProgramFormatInput,
  ) {
    return this.setup.changeFormat(id, body.format);
  }

  /** Intitulés des UE et matières de la formation, à compléter (D-102). */
  @RequirePermission(P.curriculum)
  @Get(':id/labels')
  async labelsTemplate(@Param('id', idPipe) id: string, @Res() res: Response): Promise<void> {
    const file = await this.labels.template(id);
    sendXlsxBuffer(res, file.fileName, file.buffer);
  }

  /** Import « code → intitulé » : aperçu, puis enregistrement avec `apply=true` (D-102). */
  @RequirePermission(P.curriculum)
  @Post(':id/labels')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2 } }),
  )
  importLabels(
    @Param('id', idPipe) id: string,
    @UploadedFile() file: UploadedImage | undefined,
    @Body(new ZodValidationPipe(curriculumLabelsImportSchema)) body: CurriculumLabelsImportInput,
  ) {
    return this.labels.import(id, file, body);
  }

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(programListQuerySchema)) query: ProgramListQuery) {
    return this.structure.listPrograms(query);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.structure.getProgram(id);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(programSchema)) body: ProgramInput) {
    return this.structure.createProgram(body);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateProgramSchema)) body: UpdateProgramInput,
  ) {
    return this.structure.updateProgram(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.structure.archiveProgram(id, true);
  }

  @RequirePermission(P.manage)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.structure.archiveProgram(id, false);
  }

  @RequirePermission(P.manage)
  @Post(':id/levels')
  createLevel(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(levelSchema)) body: LevelInput,
  ) {
    return this.structure.createLevel(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/specializations')
  createSpecialization(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(specializationSchema)) body: SpecializationInput,
  ) {
    return this.structure.createSpecialization(id, body);
  }
}

@Controller('levels')
export class LevelsController {
  constructor(private readonly structure: StructureService) {}

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateLevelSchema)) body: UpdateLevelInput,
  ) {
    return this.structure.updateLevel(id, body);
  }

  @RequirePermission(P.manage)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.structure.deleteLevel(id);
  }
}

@Controller('specializations')
export class SpecializationsController {
  constructor(private readonly structure: StructureService) {}

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateSpecializationSchema)) body: UpdateSpecializationInput,
  ) {
    return this.structure.updateSpecialization(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.structure.archiveSpecialization(id, true);
  }

  @RequirePermission(P.manage)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.structure.archiveSpecialization(id, false);
  }
}

@Controller('subjects')
export class SubjectsController {
  constructor(private readonly structure: StructureService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(subjectListQuerySchema)) query: SubjectListQuery) {
    return this.structure.listSubjects(query);
  }

  @RequirePermission(P.read)
  @Get('export')
  async export(
    @Query(new ZodValidationPipe(subjectListQuerySchema)) query: SubjectListQuery,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.structure.listSubjects({
      ...query,
      page: 1,
      pageSize: MAX_EXPORT_ROWS,
    });
    if (result.meta.total > MAX_EXPORT_ROWS) {
      throw new ApiException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'EXPORT_TOO_LARGE',
        `L'export est limité à ${MAX_EXPORT_ROWS.toLocaleString('fr-SN')} lignes : précisez les filtres.`,
      );
    }
    await sendXlsx(
      res,
      'matieres',
      'Matières',
      [
        { header: 'Code', width: 12, value: (s) => s.code },
        { header: 'Intitulé', width: 36, value: (s) => s.name },
        {
          header: 'Types de cours',
          width: 30,
          value: (s) => s.courseTypes.map((t) => COURSE_TYPE_LABELS[t]).join(', '),
        },
        { header: 'Volume horaire', width: 14, value: (s) => s.defaultHours },
        { header: 'Coefficient', width: 12, value: (s) => s.defaultCoefficient },
        { header: 'Crédits', width: 10, value: (s) => s.defaultCredits },
        { header: 'Maquettes', width: 10, value: (s) => s.usageCount },
        { header: 'Archivée', width: 10, value: (s) => (s.archivedAt ? 'Oui' : 'Non') },
      ],
      result.data,
    );
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.structure.getSubject(id);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(subjectSchema)) body: SubjectInput) {
    return this.structure.createSubject(body);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateSubjectSchema)) body: UpdateSubjectInput,
  ) {
    return this.structure.updateSubject(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.structure.archiveSubject(id, true);
  }

  @RequirePermission(P.manage)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.structure.archiveSubject(id, false);
  }
}

@Controller('classes')
export class ClassesController {
  constructor(private readonly structure: StructureService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(classListQuerySchema)) query: ClassListQuery) {
    return this.structure.listClasses(query);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.structure.getClass(id);
  }

  @RequirePermission(P.manage)
  @Post()
  create(@Body(new ZodValidationPipe(classSchema)) body: ClassInput) {
    return this.structure.createClass(body);
  }

  @RequirePermission(P.manage)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateClassSchema)) body: UpdateClassInput,
  ) {
    return this.structure.updateClass(id, body);
  }

  @RequirePermission(P.manage)
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@Param('id', idPipe) id: string) {
    return this.structure.archiveClass(id, true);
  }

  @RequirePermission(P.manage)
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@Param('id', idPipe) id: string) {
    return this.structure.archiveClass(id, false);
  }
}

@Controller('curricula')
export class CurriculaController {
  constructor(private readonly curricula: CurriculaService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(curriculumListQuerySchema)) query: CurriculumListQuery) {
    return this.curricula.list(query);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.curricula.get(id);
  }

  @RequirePermission(P.read)
  @Get(':id/grading-structure')
  gradingStructure(@Param('id', idPipe) id: string, @Query(levelQuery) query: { levelId: string }) {
    return this.curricula.gradingStructure(id, query.levelId);
  }

  @RequirePermission(P.curriculum)
  @Post()
  create(@Body(new ZodValidationPipe(curriculumSchema)) body: CurriculumInput) {
    return this.curricula.create(body);
  }

  @RequirePermission(P.curriculum)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateCurriculumSchema)) body: UpdateCurriculumInput,
  ) {
    return this.curricula.update(id, body);
  }

  @RequirePermission(P.curriculum)
  @Post(':id/duplicate')
  duplicate(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(duplicateCurriculumSchema)) body: DuplicateCurriculumInput,
  ) {
    return this.curricula.duplicate(id, body);
  }

  @RequirePermission(P.curriculum)
  @Post(':id/units')
  createUnit(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(teachingUnitSchema)) body: TeachingUnitInput,
  ) {
    return this.curricula.createUnit(id, body);
  }
}

@Controller('teaching-units')
export class TeachingUnitsController {
  constructor(private readonly curricula: CurriculaService) {}

  @RequirePermission(P.curriculum)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateTeachingUnitSchema)) body: UpdateTeachingUnitInput,
  ) {
    return this.curricula.updateUnit(id, body);
  }

  @RequirePermission(P.curriculum)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.curricula.deleteUnit(id);
  }

  @RequirePermission(P.curriculum)
  @Post(':id/subjects')
  addSubject(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(curriculumSubjectSchema)) body: CurriculumSubjectInput,
  ) {
    return this.curricula.addSubject(id, body);
  }
}

@Controller('curriculum-subjects')
export class CurriculumSubjectsController {
  constructor(private readonly curricula: CurriculaService) {}

  @RequirePermission(P.curriculum)
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateCurriculumSubjectSchema)) body: UpdateCurriculumSubjectInput,
  ) {
    return this.curricula.updateSubject(id, body);
  }

  @RequirePermission(P.curriculum)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', idPipe) id: string) {
    return this.curricula.removeSubject(id);
  }
}

@Controller('grading-rules')
export class GradingRulesController {
  constructor(private readonly rules: GradingRulesService) {}

  @RequirePermission(P.read)
  @Get()
  list(@Query(new ZodValidationPipe(gradingRuleListQuerySchema)) query: GradingRuleListQuery) {
    return this.rules.list(query);
  }

  @RequirePermission(P.read)
  @Get('presets')
  presets() {
    return this.rules.presets();
  }

  @RequirePermission(P.read)
  @Get('resolve')
  resolve(
    @Query(new ZodValidationPipe(resolveGradingRuleQuerySchema)) query: ResolveGradingRuleQuery,
  ) {
    return this.rules.resolve(query);
  }

  /** Simulateur : calcule sur des notes fictives, n'enregistre rien. */
  @RequirePermission(P.read)
  @Post('simulate')
  @HttpCode(HttpStatus.OK)
  simulate(@Body(new ZodValidationPipe(gradingSimulationSchema)) body: GradingSimulationInput) {
    return this.rules.simulate(body);
  }

  @RequirePermission(P.read)
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.rules.get(id);
  }

  @RequirePermission(P.gradingRule)
  @Post()
  save(@Body(new ZodValidationPipe(gradingRuleSchema)) body: GradingRuleInput) {
    return this.rules.save(body);
  }

  @RequirePermission(P.gradingRule)
  @Post(':id/retire')
  @HttpCode(HttpStatus.OK)
  retire(@Param('id', idPipe) id: string) {
    return this.rules.retire(id);
  }
}

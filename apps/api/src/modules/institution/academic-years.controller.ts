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
} from '@nestjs/common';
import {
  academicPeriodSchema,
  academicYearSchema,
  listQuerySchema,
  selectAcademicYearSchema,
  updateAcademicPeriodSchema,
  updateAcademicYearSchema,
  uuidSchema,
  type AcademicPeriodInput,
  type AcademicYearInput,
  type ListQuery,
  type SelectAcademicYearInput,
  type UpdateAcademicPeriodInput,
  type UpdateAcademicYearInput,
} from '@educore/validation';
import { Authenticated, RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { AcademicYearsService } from './academic-years.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@Controller('academic-years')
export class AcademicYearsController {
  constructor(private readonly years: AcademicYearsService) {}

  /** Sélecteur du header : ouvert à tout membre de l'établissement (lecture du nom et du statut seulement). */
  @Authenticated()
  @Get('options')
  options() {
    return this.years.options();
  }

  /** Mémorise l'année choisie dans la session : elle est transmise à l'API à chaque requête. */
  @Authenticated()
  @Post('select')
  @HttpCode(HttpStatus.OK)
  select(@Body(new ZodValidationPipe(selectAcademicYearSchema)) body: SelectAcademicYearInput) {
    return this.years.select(body.academicYearId);
  }

  @RequirePermission('institution.settings.read')
  @Get()
  list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery) {
    return this.years.list(query);
  }

  @RequirePermission('institution.settings.read')
  @Get(':id')
  get(@Param('id', idPipe) id: string) {
    return this.years.get(id);
  }

  @RequirePermission('institution.academic_year.manage')
  @Post()
  create(@Body(new ZodValidationPipe(academicYearSchema)) body: AcademicYearInput) {
    return this.years.create(body);
  }

  @RequirePermission('institution.academic_year.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateAcademicYearSchema)) body: UpdateAcademicYearInput,
  ) {
    return this.years.update(id, body);
  }

  @RequirePermission('institution.academic_year.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.years.remove(id);
  }

  @RequirePermission('institution.academic_year.manage')
  @Post(':id/open')
  @HttpCode(HttpStatus.OK)
  open(@Param('id', idPipe) id: string) {
    return this.years.open(id);
  }

  @RequirePermission('institution.academic_year.manage')
  @Post(':id/set-current')
  @HttpCode(HttpStatus.OK)
  setCurrent(@Param('id', idPipe) id: string) {
    return this.years.setCurrent(id);
  }

  @RequirePermission('institution.academic_year.close')
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id', idPipe) id: string) {
    return this.years.close(id);
  }

  @RequirePermission('institution.academic_year.manage')
  @Post(':id/periods')
  createPeriod(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(academicPeriodSchema)) body: AcademicPeriodInput,
  ) {
    return this.years.createPeriod(id, body);
  }
}

@Controller('academic-periods')
export class AcademicPeriodsController {
  constructor(private readonly years: AcademicYearsService) {}

  @RequirePermission('institution.academic_year.manage')
  @Patch(':id')
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateAcademicPeriodSchema)) body: UpdateAcademicPeriodInput,
  ) {
    return this.years.updatePeriod(id, body);
  }

  @RequirePermission('institution.academic_year.manage')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', idPipe) id: string): Promise<void> {
    await this.years.removePeriod(id);
  }
}

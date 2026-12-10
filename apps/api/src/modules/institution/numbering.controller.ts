import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import type { NumberingType } from '@educore/shared';
import {
  numberingSequenceSchema,
  numberingTypeSchema,
  type NumberingSequenceInput,
} from '@educore/validation';
import { RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { NumberingService } from './numbering.service';

@Controller('numbering-sequences')
export class NumberingController {
  constructor(private readonly numbering: NumberingService) {}

  @RequirePermission('institution.numbering.manage')
  @Get()
  list() {
    return this.numbering.list();
  }

  @RequirePermission('institution.numbering.manage')
  @Put(':type')
  configure(
    @Param('type', new ZodValidationPipe(numberingTypeSchema)) type: NumberingType,
    @Body(new ZodValidationPipe(numberingSequenceSchema)) body: NumberingSequenceInput,
  ) {
    return this.numbering.configure(type, body);
  }
}

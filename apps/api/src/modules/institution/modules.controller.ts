import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { setModuleEnabledSchema, type SetModuleEnabledInput } from '@educore/validation';
import { RequirePermission } from '../../core/auth/decorators';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { ModulesService } from './modules.service';

@Controller('institution/modules')
export class ModulesController {
  constructor(private readonly modules: ModulesService) {}

  @RequirePermission('institution.settings.read')
  @Get()
  list() {
    return this.modules.list();
  }

  @RequirePermission('institution.module.toggle')
  @Patch(':code')
  setEnabled(
    @Param('code') code: string,
    @Body(new ZodValidationPipe(setModuleEnabledSchema)) body: SetModuleEnabledInput,
  ) {
    return this.modules.setEnabled(code, body.enabled);
  }
}

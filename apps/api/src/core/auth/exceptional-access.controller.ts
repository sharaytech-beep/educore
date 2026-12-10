import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  listQuerySchema,
  requestExceptionalAccessSchema,
  type ListQuery,
  type RequestExceptionalAccessInput,
} from '@educore/validation';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import { RequirePermission } from './decorators';
import { ExceptionalAccessService } from './exceptional-access.service';

@Controller()
export class ExceptionalAccessController {
  constructor(private readonly service: ExceptionalAccessService) {}

  /** Demande du Super Admin (hors établissement). */
  @RequirePermission('platform.exceptional_access.request')
  @Post('platform/exceptional-access')
  request(
    @Body(new ZodValidationPipe(requestExceptionalAccessSchema))
    body: RequestExceptionalAccessInput,
  ) {
    return this.service.request(body);
  }

  /** Liste des accès exceptionnels de l'établissement courant (direction). */
  @RequirePermission('platform.exceptional_access.review')
  @Get('exceptional-access')
  list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery) {
    return this.service.list(query);
  }

  @RequirePermission('platform.exceptional_access.review')
  @Post('exceptional-access/:id/revoke')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND })) id: string,
  ): Promise<void> {
    await this.service.revoke(id);
  }
}

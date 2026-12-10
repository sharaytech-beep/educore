import { Controller, Get, Query } from '@nestjs/common';
import { listQuerySchema, type ListQuery } from '@educore/validation';
import { currentContext } from '../context/request-context';
import { RequirePermission } from '../auth/decorators';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import { AuditRepository } from './audit.repository';

/** Journal d'audit de l'établissement courant, réservé aux titulaires de audit.log.read. */
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly repository: AuditRepository) {}

  @RequirePermission('audit.log.read')
  @Get()
  async list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery) {
    const institutionId = currentContext().institutionId as string;
    const { total, rows } = await this.repository.list(institutionId, {
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      q: query.q,
      desc: query.sort !== 'createdAt',
    });
    return {
      data: rows,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }
}

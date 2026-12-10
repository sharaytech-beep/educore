import { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Valide un corps, une query ou des paramètres avec un schéma Zod de `packages/validation`.
 * En cas d'échec, la ZodError est transformée en 400 VALIDATION_ERROR par ApiExceptionFilter.
 *
 * Exemple : @Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    return this.schema.parse(value);
  }
}

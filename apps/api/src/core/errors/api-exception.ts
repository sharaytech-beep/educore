import { HttpStatus } from '@nestjs/common';

/**
 * Erreur métier volontaire, renvoyée au client au format standard
 * { error: { code, message, details } } avec un message compréhensible en français.
 *
 * Exemple : throw new ApiException(HttpStatus.CONFLICT, 'INVOICE_ALREADY_PAID', 'Cette facture est déjà payée.');
 */
export class ApiException extends Error {
  constructor(
    public readonly status: HttpStatus,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiException';
  }
}

import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { MissingTenantContextError } from '@educore/database';
import type { ApiErrorBody } from '@educore/validation';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { ApiException } from './api-exception';

/** Codes et messages par défaut des erreurs HTTP. Les messages techniques de Nest ne sont jamais renvoyés tels quels. */
const DEFAULTS: Record<number, { code: string; message: string }> = {
  400: { code: 'BAD_REQUEST', message: 'La requête est invalide.' },
  401: {
    code: 'UNAUTHENTICATED',
    message: 'Vous devez être connecté pour effectuer cette action.',
  },
  403: { code: 'FORBIDDEN', message: "Vous n'avez pas la permission d'effectuer cette action." },
  404: { code: 'NOT_FOUND', message: 'Ressource introuvable.' },
  405: { code: 'METHOD_NOT_ALLOWED', message: 'Méthode non autorisée.' },
  409: { code: 'CONFLICT', message: "L'opération est en conflit avec l'état actuel des données." },
  413: { code: 'PAYLOAD_TOO_LARGE', message: 'Les données envoyées sont trop volumineuses.' },
  415: {
    code: 'UNSUPPORTED_MEDIA_TYPE',
    message: "Le format des données envoyées n'est pas accepté.",
  },
  429: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Trop de requêtes. Veuillez réessayer dans quelques instants.',
  },
  503: { code: 'SERVICE_UNAVAILABLE', message: 'Le service est momentanément indisponible.' },
};

const INTERNAL = {
  code: 'INTERNAL_ERROR',
  message: 'Une erreur interne est survenue. Veuillez réessayer.',
};

export function toApiError(exception: unknown): { status: number; body: ApiErrorBody } {
  if (exception instanceof ApiException) {
    return {
      status: exception.status,
      body: {
        error: { code: exception.code, message: exception.message, details: exception.details },
      },
    };
  }

  if (exception instanceof ZodError) {
    return {
      status: HttpStatus.BAD_REQUEST,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Les données envoyées sont invalides.',
          details: exception.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
    };
  }

  // Route d'un établissement appelée sans établissement courant (ex. Super Admin sans accès exceptionnel) :
  // refus clair plutôt qu'une erreur interne. Aucune donnée n'a été lue.
  if (exception instanceof MissingTenantContextError) {
    return {
      status: HttpStatus.FORBIDDEN,
      body: {
        error: {
          code: 'NO_INSTITUTION',
          message: 'Choisissez un établissement pour accéder à ces informations.',
        },
      },
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const fallback =
      DEFAULTS[status] ??
      (status >= 500 ? INTERNAL : { code: 'ERROR', message: 'La requête a échoué.' });
    return { status, body: { error: { ...fallback } } };
  }

  return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: { error: { ...INTERNAL } } };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ApiExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = toApiError(exception);

    if (status >= 500) {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
      );
    }

    response.status(status).json(body);
  }
}

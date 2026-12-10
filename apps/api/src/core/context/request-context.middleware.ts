import type { NextFunction, Request, Response } from 'express';
import { runWithContext } from './request-context';

/** Ouvre le contexte de la requête : tout le traitement (guards, services, Prisma) s'exécute à l'intérieur. */
export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  runWithContext(
    {
      requestId: () => (req as Request & { id?: unknown }).id?.toString(),
      ip: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 300),
    },
    next,
  );
}

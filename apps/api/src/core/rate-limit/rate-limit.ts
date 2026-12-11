import {
  HttpStatus,
  Inject,
  Injectable,
  Module,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { currentContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';

const RATE_LIMIT_KEY = 'educore:rate-limit';

/** Limite de débit par adresse IP sur une route publique (anti-spam) : `limit` appels par `windowSeconds`. */
export const RateLimit = (limit: number, windowSeconds: number) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds });

/** Compteur à fenêtre fixe, en mémoire de l'instance (une instance d'API par établissement en V1). */
export class FixedWindowLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  hit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + windowMs });
      if (this.hits.size > 50_000) this.prune(now);
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  }

  private prune(now: number): void {
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
  }
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limiter = new FixedWindowLimiter();

  constructor(
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const rule = this.reflector.get<{ limit: number; windowSeconds: number } | undefined>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (!rule) return true;
    const ip = currentContext().ip ?? 'inconnue';
    const key = `${context.getClass().name}.${context.getHandler().name}:${ip}`;
    const limit = rule.limit * this.env.RATE_LIMIT_FACTOR;
    if (this.limiter.hit(key, limit, rule.windowSeconds * 1000)) return true;
    throw new ApiException(
      HttpStatus.TOO_MANY_REQUESTS,
      'TOO_MANY_REQUESTS',
      'Trop de demandes depuis votre connexion. Patientez quelques minutes puis réessayez.',
    );
  }
}

@Module({ providers: [{ provide: APP_GUARD, useClass: RateLimitGuard }] })
export class RateLimitModule {}

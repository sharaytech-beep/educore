import 'server-only';

/** Adresse de l'API vue depuis le serveur Next (dev : localhost ; Kubernetes : le Service interne). */
const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

export type ServiceStatus = 'ok' | 'error' | 'unreachable';

export interface PlatformHealth {
  api: ServiceStatus;
  database: ServiceStatus;
  redis: ServiceStatus;
}

/**
 * Lit l'état réel de la plateforme sur GET /api/v1/health (aucune valeur codée en dur).
 * Si l'API ne répond pas, chaque service est marqué « injoignable ».
 */
export async function getPlatformHealth(): Promise<PlatformHealth> {
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/v1/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    const body = (await res.json()) as {
      checks?: { database?: ServiceStatus; redis?: ServiceStatus };
    };
    return {
      api: 'ok',
      database: body.checks?.database ?? 'error',
      redis: body.checks?.redis ?? 'error',
    };
  } catch {
    return { api: 'unreachable', database: 'unreachable', redis: 'unreachable' };
  }
}

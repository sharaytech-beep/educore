import 'server-only';
import type { MeResponse } from '@educore/validation';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

/**
 * Session courante, lue côté serveur auprès de l'API (GET /auth/me) avec le cookie du navigateur.
 * null : pas de session valide.
 */
export async function getMe(): Promise<MeResponse | null> {
  const cookieHeader = (await cookies()).toString();
  if (!cookieHeader) return null;
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/v1/auth/me`, {
      headers: { cookie: cookieHeader },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401) return null;
    if (!res.ok) throw new Error(`GET /auth/me : ${res.status}`);
    return (await res.json()) as MeResponse;
  } catch (error) {
    // API injoignable : on ne laisse pas entrer, on le dit.
    throw new Error(`Session illisible : ${(error as Error).message}`);
  }
}

/** Page à afficher selon l'état de la session (null : la session est complète). */
export function nextStepFor(me: MeResponse): string | null {
  switch (me.state) {
    case 'mfa_required':
      return '/connexion/code';
    case 'mfa_setup_required':
      return '/connexion/configurer-mfa';
    case 'password_change_required':
      return '/changer-mot-de-passe';
    default:
      if (!me.activeInstitution && !me.user.isPlatformAdmin && me.institutions.length > 0) {
        return '/choisir-etablissement';
      }
      return null;
  }
}

/** Session complète obligatoire : sinon redirection vers la connexion ou l'étape manquante. */
export async function requireMe(currentPath = '/'): Promise<MeResponse> {
  const me = await getMe();
  if (!me) redirect(`/connexion?suite=${encodeURIComponent(currentPath)}`);
  const step = nextStepFor(me);
  if (step) redirect(step);
  return me;
}

export type ServerApiResult<T> =
  { ok: true; data: T } | { ok: false; status: number; message: string };

/** GET sur l'API depuis un composant serveur, avec le cookie de session du navigateur. */
export async function serverApi<T>(path: string): Promise<ServerApiResult<T>> {
  const cookieHeader = (await cookies()).toString();
  const res = await fetch(`${API_INTERNAL_URL}/api/v1${path}`, {
    headers: { cookie: cookieHeader },
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (res.ok) return { ok: true, data: (await res.json()) as T };
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  return { ok: false, status: res.status, message: body?.error?.message ?? 'La requête a échoué.' };
}

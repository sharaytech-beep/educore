/**
 * Appels à l'API depuis le navigateur. Toujours sur le même domaine (/api/v1/…) : le cookie de session httpOnly
 * est envoyé automatiquement, aucun jeton n'est manipulé en JavaScript.
 */
export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: Array<{ path: string; message: string }>;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export async function apiFetch<T = unknown>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown } = {},
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const text = await res.text();
    const json = text ? (JSON.parse(text) as unknown) : undefined;
    if (res.ok) return { ok: true, data: json as T };
    const error = (json as { error?: Omit<ApiError, 'status'> } | undefined)?.error;
    return {
      ok: false,
      error: {
        status: res.status,
        code: error?.code ?? 'ERROR',
        message: error?.message ?? 'La requête a échoué. Réessayez.',
        details: error?.details as ApiError['details'],
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.',
      },
    };
  }
}

/** Envoi d'un fichier (multipart) : le navigateur pose lui-même l'en-tête Content-Type et sa frontière. */
export async function apiUpload<T = unknown>(path: string, file: File): Promise<ApiResult<T>> {
  const form = new FormData();
  form.append('file', file);
  try {
    const res = await fetch(`/api/v1${path}`, {
      method: 'POST',
      body: form,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => undefined)) as unknown;
    if (res.ok) return { ok: true, data: json as T };
    const error = (json as { error?: Omit<ApiError, 'status'> } | undefined)?.error;
    return {
      ok: false,
      error: {
        status: res.status,
        code: error?.code ?? 'ERROR',
        message: error?.message ?? 'L’envoi du fichier a échoué. Réessayez.',
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.',
      },
    };
  }
}

/** Formulaire multipart (fichier et champs) : POST ou PUT. Les erreurs gardent leurs détails (aperçu d'import…). */
export async function apiForm<T = unknown>(
  path: string,
  form: FormData,
  method: 'POST' | 'PUT' = 'POST',
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method,
      body: form,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const json = (await res.json().catch(() => undefined)) as unknown;
    if (res.ok) return { ok: true, data: json as T };
    const error = (json as { error?: Omit<ApiError, 'status'> } | undefined)?.error;
    return {
      ok: false,
      error: {
        status: res.status,
        code: error?.code ?? 'ERROR',
        message: error?.message ?? 'L’envoi a échoué. Réessayez.',
        details: error?.details as ApiError['details'],
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Le serveur est injoignable. Vérifiez votre connexion et réessayez.',
      },
    };
  }
}

/** Message d'erreur d'un champ renvoyé par l'API (details: [{ path, message }]). */
export function fieldError(error: ApiError | null, field: string): string | undefined {
  const details = error?.details;
  return Array.isArray(details) ? details.find((d) => d.path === field)?.message : undefined;
}

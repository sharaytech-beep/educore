import type { ApiError } from './api-client';

/** Télécharge un fichier produit par l'API (export Excel…) sans quitter la page. */
export async function downloadFile(
  path: string,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  try {
    const res = await fetch(`/api/v1${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      ...(init.body !== undefined
        ? { body: JSON.stringify(init.body), headers: { 'Content-Type': 'application/json' } }
        : {}),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => undefined)) as
        { error?: { code: string; message: string } } | undefined;
      return {
        ok: false,
        error: {
          status: res.status,
          code: json?.error?.code ?? 'ERROR',
          message: json?.error?.message ?? 'Le téléchargement a échoué. Réessayez.',
        },
      };
    }
    const disposition = res.headers.get('content-disposition') ?? '';
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
    const name =
      (encoded ? decodeURIComponent(encoded) : undefined) ??
      /filename="([^"]+)"/.exec(disposition)?.[1] ??
      'export.xlsx';
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: { status: 0, code: 'NETWORK_ERROR', message: 'Le serveur est injoignable.' },
    };
  }
}

/** Ouvre un PDF produit par l'API (GET ou POST) dans un nouvel onglet, sans l'enregistrer. */
export async function openPdf(
  path: string,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {},
): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  // L'onglet est ouvert tout de suite (sinon le navigateur le bloque comme fenêtre surgissante).
  const tab = window.open('', '_blank');
  try {
    const res = await fetch(`/api/v1${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      ...(init.body !== undefined
        ? { body: JSON.stringify(init.body), headers: { 'Content-Type': 'application/json' } }
        : {}),
    });
    if (!res.ok) {
      tab?.close();
      const json = (await res.json().catch(() => undefined)) as
        { error?: { code: string; message: string; details?: ApiError['details'] } } | undefined;
      return {
        ok: false,
        error: {
          status: res.status,
          code: json?.error?.code ?? 'ERROR',
          message: json?.error?.message ?? 'Le document n’a pas pu être produit. Réessayez.',
          details: json?.error?.details,
        },
      };
    }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { ok: true };
  } catch {
    tab?.close();
    return {
      ok: false,
      error: { status: 0, code: 'NETWORK_ERROR', message: 'Le serveur est injoignable.' },
    };
  }
}

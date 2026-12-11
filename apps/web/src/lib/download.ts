import type { ApiError } from './api-client';

/** Télécharge un fichier produit par l'API (export Excel…) sans quitter la page. */
export async function downloadFile(
  path: string,
): Promise<{ ok: true } | { ok: false; error: ApiError }> {
  try {
    const res = await fetch(`/api/v1${path}`, { credentials: 'same-origin', cache: 'no-store' });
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
    const name =
      /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'export.xlsx';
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

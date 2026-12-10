import type { CookieOptions, Request, Response } from 'express';

/**
 * Cookie de session : httpOnly, SameSite=Lax, Secure en HTTPS.
 * En HTTPS, le préfixe __Host- interdit qu'un sous-domaine le remplace (Path=/, Secure, pas de Domain).
 */
export function sessionCookieName(secure: boolean): string {
  return secure ? '__Host-educore_session' : 'educore_session';
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try {
      out[name] = decodeURIComponent(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

export function readSessionToken(req: Request, secure: boolean): string | undefined {
  return parseCookies(req.headers.cookie)[sessionCookieName(secure)];
}

function options(secure: boolean, expires?: Date): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'lax', path: '/', ...(expires ? { expires } : {}) };
}

export function setSessionCookie(
  res: Response,
  token: string,
  expires: Date,
  secure: boolean,
): void {
  res.cookie(sessionCookieName(secure), token, options(secure, expires));
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  res.clearCookie(sessionCookieName(secure), options(secure));
}

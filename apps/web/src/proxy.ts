import { NextResponse, type NextRequest } from 'next/server';
import { SITE_PATHS } from './site/paths';

/**
 * Première barrière, rapide : sans cookie de session, on renvoie vers la connexion.
 * Ce n'est qu'une redirection de confort : la vraie vérification est faite par l'API à chaque appel
 * et par le layout protégé (lib/session.ts), qui lit la session auprès de l'API.
 */
const PUBLIC_PATHS = [
  '/connexion',
  '/mot-de-passe-oublie',
  '/reinitialiser-mot-de-passe',
  '/invitation',
  '/verifier-email',
  '/candidater',
  '/verifier',
  '/decouvrir',
  ...SITE_PATHS,
];
const SESSION_COOKIES = ['educore_session', '__Host-educore_session'];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isPublic) return NextResponse.next();

  const hasSession = SESSION_COOKIES.some((name) => request.cookies.has(name));
  if (hasSession) return NextResponse.next();

  const url = request.nextUrl.clone();
  // Visiteur sans session sur l'adresse principale : le site d'IUP-Santé (D-87), à la même adresse ; le lien
  // « EDUCORE » de la barre du haut mène à la connexion.
  if (pathname === '/') {
    url.pathname = '/accueil';
    url.search = '';
    return NextResponse.rewrite(url);
  }
  url.pathname = '/connexion';
  url.search = pathname === '/' ? '' : `?suite=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Ni l'API, ni les fichiers statiques et images.
  // Ni l'application installable : manifeste, service worker, page hors ligne.
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|hors-ligne.html|.*\\.(?:png|jpg|svg|ico|webp)$).*)',
  ],
};

import type { MeResponse } from '@educore/validation';

/** Page suivante après une étape de connexion, côté navigateur (même logique que lib/session.ts). */
export function pathAfterLogin(me: MeResponse, next?: string | null): string {
  if (me.state === 'mfa_required') return '/connexion/code';
  if (me.state === 'mfa_setup_required') return '/connexion/configurer-mfa';
  if (me.state === 'password_change_required') return '/changer-mot-de-passe';
  if (!me.activeInstitution && !me.user.isPlatformAdmin && me.institutions.length > 0) {
    return '/choisir-etablissement';
  }
  return safeNext(next);
}

/** N'accepte que des chemins internes (pas de redirection vers un autre site). */
export function safeNext(next?: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

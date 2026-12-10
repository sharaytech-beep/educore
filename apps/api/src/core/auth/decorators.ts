import { SetMetadata } from '@nestjs/common';
import type { PermissionCode } from '@educore/permissions';
import type { SessionState } from '@educore/validation';

/**
 * Chaque route DOIT déclarer son niveau d'accès, sinon AuthGuard la refuse (règle « fermé par défaut ») :
 *  - @Public()                    : aucune session requise (connexion, santé, mot de passe oublié…) ;
 *  - @Authenticated()             : utilisateur connecté, sans permission particulière (son propre profil) ;
 *  - @RequirePermission('a.b.c')  : permission du catalogue, vérifiée côté serveur (CLAUDE.md §5.2).
 */
export const ACCESS_KEY = 'educore:access';
export const STATES_KEY = 'educore:states';

export type AccessRule =
  | { kind: 'public' }
  | { kind: 'authenticated' }
  | { kind: 'permission'; permission: PermissionCode };

export const Public = () => SetMetadata(ACCESS_KEY, { kind: 'public' } satisfies AccessRule);

export const Authenticated = () =>
  SetMetadata(ACCESS_KEY, { kind: 'authenticated' } satisfies AccessRule);

export const RequirePermission = (permission: PermissionCode) =>
  SetMetadata(ACCESS_KEY, { kind: 'permission', permission } satisfies AccessRule);

/**
 * États de session acceptés par la route (par défaut : « active » seulement).
 * Ex. la saisie du code MFA est accessible à une session « mfa_required ».
 */
export const AllowSessionStates = (...states: SessionState[]) => SetMetadata(STATES_KEY, states);

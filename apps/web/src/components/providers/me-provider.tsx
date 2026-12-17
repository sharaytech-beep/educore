'use client';

import type { MeResponse } from '@educore/validation';
import type { PermissionCode } from '@educore/permissions';
import type { ModuleCode } from '@educore/shared';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

const MeContext = createContext<MeResponse | null>(null);

/** Session courante, lue par le layout protégé (côté serveur) puis transmise aux composants. */
export function MeProvider({ me, children }: { me: MeResponse; children: ReactNode }) {
  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}

export function useMe(): MeResponse {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe() doit être utilisé sous <MeProvider>.');
  return me;
}

/** Vrai si le module est ouvert dans l'établissement actif (masquage de l'interface, l'API vérifie aussi). */
export function useModule(module: ModuleCode): boolean {
  return !useMe().disabledModules.includes(module);
}

/**
 * Vrai si l'utilisateur a la permission dans l'établissement actif.
 * Sert UNIQUEMENT à masquer l'interface : l'API vérifie toujours la permission (CLAUDE.md §5.2).
 */
export function useCan(permission: PermissionCode): boolean {
  const me = useMe();
  const set = useMemo(() => new Set(me.permissions), [me.permissions]);
  return set.has(permission);
}

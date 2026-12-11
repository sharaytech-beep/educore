import { tenantStorage, type TenantStore } from '@educore/database';

/**
 * Contexte d'une requête HTTP, porté par AsyncLocalStorage (le même stockage que l'isolation Prisma).
 * Rempli par le middleware (IP, agent) puis par AuthGuard (utilisateur, session, établissement, permissions).
 * `institutionId` n'est renseigné que si l'utilisateur a réellement accès à l'établissement actif de sa session.
 */
export interface RequestContext extends TenantStore {
  requestId?: () => string | undefined;
  ip?: string;
  userAgent?: string;
  userId?: string;
  sessionId?: string;
  isPlatformAdmin?: boolean;
  /** Nature de l'accès à l'établissement courant. */
  access?: 'member' | 'exceptional';
  /**
   * Année académique choisie dans le header (session). Non vérifiée ici : le module établissement la contrôle
   * (elle doit exister dans l'établissement courant) et retombe sur l'année courante sinon.
   */
  academicYearId?: string;
  /**
   * Campus choisi dans le header (session ; absent = tous les campus). Il ne sert que de filtre par défaut des
   * listes (classes, étudiants, départements, salles) : ce n'est pas une restriction d'accès.
   */
  campusId?: string;
  /**
   * Modules désactivés pour l'établissement courant, ou en maintenance (D-19) : leurs routes répondent
   * 403 MODULE_DISABLED et leurs permissions sont retirées.
   */
  disabledModules?: ReadonlySet<string>;
  /** Permissions dans l'établissement courant (et permissions de plateforme du Super Admin). */
  permissions?: ReadonlySet<string>;
}

export function currentContext(): RequestContext {
  return (tenantStorage.getStore() as RequestContext | undefined) ?? {};
}

export function runWithContext<T>(context: RequestContext, fn: () => T): T {
  return tenantStorage.run(context, fn);
}

/** Contexte obligatoire : son absence signifie que le middleware n'a pas été installé (erreur de configuration). */
export function requireContext(): RequestContext {
  const store = tenantStorage.getStore() as RequestContext | undefined;
  if (!store)
    throw new Error('Contexte de requête absent : requestContextMiddleware non installé.');
  return store;
}

/**
 * Exécute `fn` dans le contexte d'un établissement donné, en gardant le reste du contexte (IP, utilisateur…).
 * Réservé aux étapes où l'établissement est déterminé autrement que par la session (lien d'invitation, accès
 * exceptionnel) : l'appelant doit avoir vérifié le droit d'y accéder.
 */
export function withTenant<T>(institutionId: string, fn: () => Promise<T>): Promise<T> {
  return tenantStorage.run({ ...currentContext(), institutionId }, async () => await fn());
}

/**
 * Lectures par les services d'autres modules depuis l'intérieur d'une transaction (abonné d'un événement) : leurs
 * requêtes ne passent pas par `tx`, il faut donc qu'elles posent elles-mêmes la variable RLS, sur leur propre
 * connexion. Ne jamais y écrire : ces écritures échapperaient à la transaction.
 */
export function outsideTransaction<T>(fn: () => Promise<T>): Promise<T> {
  return tenantStorage.run({ ...currentContext(), inTransaction: false }, async () => await fn());
}

/** Campus choisi dans le header, s'il y en a un : filtre par défaut des listes (module 05). */
export function activeCampusId(): string | undefined {
  return (tenantStorage.getStore() as RequestContext | undefined)?.campusId;
}

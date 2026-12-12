/** Permissions du module 22, bibliothèque numérique (catalogue : packages/permissions, PERMISSIONS.md §3). */
export const LibraryPermissions = {
  manage: 'library.catalog.manage',
  read: 'library.resource.read',
} as const;

export const LibraryAudit = {
  created: 'library.resource.created',
  updated: 'library.resource.updated',
  removed: 'library.resource.removed',
} as const;

import type { ReportCategory } from '@educore/validation';

/** Permissions du module 18 (catalogue : packages/permissions). Elles valent pour tout l'établissement. */
export const ReportingPermissions = {
  admin: 'reporting.admin.read',
  academic: 'reporting.academic.read',
  finance: 'reporting.finance.read',
  export: 'reporting.export.run',
} as const;

export const CATEGORY_PERMISSION: Record<ReportCategory, string> = {
  admin: ReportingPermissions.admin,
  academic: ReportingPermissions.academic,
  finance: ReportingPermissions.finance,
};

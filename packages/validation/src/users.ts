import { z } from 'zod';
import { personNameSchema, roleScopeSchema } from './auth';
import { uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

/** Module 03 : administration des utilisateurs, des rôles et du journal d'audit. */

export const MEMBER_STATUSES = ['active', 'invited', 'disabled'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];
export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: 'Actif',
  invited: 'Invité',
  disabled: 'Désactivé',
};

export const ROLE_SCOPE_LABELS = {
  institution: 'Tout l’établissement',
  campus: 'Campus',
  department: 'Département',
  class: 'Classe',
} as const;

export const userListQuerySchema = listQuerySchema.extend({
  status: z.enum(MEMBER_STATUSES).optional(),
  roleId: uuidSchema.optional(),
  campusId: uuidSchema.optional(),
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const updateUserSchema = z
  .object({ firstName: personNameSchema, lastName: personNameSchema })
  .partial();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const assignRoleSchema = z
  .object({
    roleId: uuidSchema,
    scopeType: roleScopeSchema.default('institution'),
    scopeId: uuidSchema.nullable().optional(),
  })
  .refine((v) => (v.scopeType === 'institution') === !v.scopeId, {
    path: ['scopeId'],
    message: 'La portée doit être précisée (sauf pour tout l’établissement).',
  });
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;

export interface UserRoleDto {
  /** Identifiant de l'attribution (user_roles.id). */
  id: string;
  roleId: string;
  roleName: string;
  roleCode: string | null;
  scopeType: keyof typeof ROLE_SCOPE_LABELS;
  scopeId: string | null;
  /** Nom du campus, du département ou de la classe de la portée. */
  scopeLabel: string | null;
}

export interface UserListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  status: MemberStatus;
  roles: UserRoleDto[];
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  memberSince: string;
}

export interface UserSessionDto {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  ip: string | null;
  userAgent: string | null;
  current: boolean;
}

export interface UserDetail extends UserListItem {
  emailVerified: boolean;
  /** Le compte appartient aussi à d'autres établissements : son nom n'est modifiable que par lui-même. */
  sharedAccount: boolean;
  sessions: UserSessionDto[];
}

export interface PendingInvitationDto {
  id: string;
  email: string;
  roleName: string;
  scopeType: keyof typeof ROLE_SCOPE_LABELS;
  scopeLabel: string | null;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

export const invitationListQuerySchema = listQuerySchema;

// ─── Rôles ───

const permissionCodeSchema = z
  .string()
  .regex(/^[a-z][a-z_]*\.[a-z][a-z_]*\.[a-z][a-z_]*$/, 'Permission invalide.');

export const roleSchema = z.object({
  name: z.string().trim().min(2, 'Le nom doit comporter au moins 2 caractères.').max(80),
  description: z.string().trim().max(300).nullable().optional(),
  isSensitive: z.boolean().default(false),
  permissions: z.array(permissionCodeSchema).max(500).default([]),
});
export type RoleInput = z.infer<typeof roleSchema>;

export const updateRoleSchema = roleSchema.omit({ permissions: true }).partial();
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export const rolePermissionsSchema = z.object({
  permissions: z.array(permissionCodeSchema).max(500),
});
export type RolePermissionsInput = z.infer<typeof rolePermissionsSchema>;

export interface RoleDto {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  isSystem: boolean;
  isSensitive: boolean;
  /** Rôle dont les permissions ne se modifient pas (Directeur général : évite de se retirer l'accès). */
  locked: boolean;
  memberCount: number;
  permissionCount: number;
}

export interface RoleDetail extends RoleDto {
  permissions: string[];
}

export interface PermissionGroup {
  module: string;
  label: string;
  /** Module désactivé dans l'établissement : ses permissions restent attribuables mais sans effet. */
  disabled: boolean;
  permissions: Array<{ code: string; label: string }>;
}

export interface RoleTemplateDto {
  key: string;
  name: string;
  description: string;
  permissions: string[];
}

// ─── Journal d'audit ───

export const auditListQuerySchema = listQuerySchema.extend({
  actorUserId: uuidSchema.optional(),
  action: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(60).optional(),
  from: z.iso.date({ error: 'Date invalide.' }).optional(),
  to: z.iso.date({ error: 'Date invalide.' }).optional(),
});
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;

export interface AuditLogDto {
  id: string;
  action: string;
  label: string;
  entityType: string;
  entityId: string | null;
  actor: { id: string; name: string } | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
}

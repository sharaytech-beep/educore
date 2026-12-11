import { z } from 'zod';

/** E-mail normalisé en minuscules (l'unicité en base est insensible à la casse). */
export const emailSchema = z
  .string({ error: "L'adresse e-mail est obligatoire." })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "L'adresse e-mail n'est pas valide." }).max(254));

/** Politique de mot de passe : au moins 10 caractères, une lettre et un chiffre. */
export const passwordSchema = z
  .string({ error: 'Le mot de passe est obligatoire.' })
  .min(10, 'Le mot de passe doit contenir au moins 10 caractères.')
  .max(128, 'Le mot de passe ne doit pas dépasser 128 caractères.')
  .regex(/\p{L}/u, 'Le mot de passe doit contenir au moins une lettre.')
  .regex(/\d/, 'Le mot de passe doit contenir au moins un chiffre.');

const tokenSchema = z
  .string({ error: 'Le lien est invalide.' })
  .regex(/^[A-Za-z0-9_-]{32,128}$/, 'Le lien est invalide.');

export const personNameSchema = z.string().trim().min(1, 'Ce champ est obligatoire.').max(100);

export const loginSchema = z.object({
  email: emailSchema,
  // À la connexion, on ne réapplique pas la politique : un ancien mot de passe doit rester utilisable.
  password: z.string().min(1, 'Le mot de passe est obligatoire.').max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Le code doit contenir 6 chiffres.');

export const mfaVerifySchema = z.union([
  z.object({ code: totpCodeSchema }),
  z.object({
    recoveryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{5}-?[A-Z0-9]{5}$/, 'Le code de secours est invalide.'),
  }),
]);
export type MfaVerifyInput = z.infer<typeof mfaVerifySchema>;

export const mfaActivateSchema = z.object({ code: totpCodeSchema });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({ token: tokenSchema, password: passwordSchema });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Le mot de passe actuel est obligatoire.').max(128),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ['newPassword'],
    message: "Le nouveau mot de passe doit être différent de l'ancien.",
  });

export const verifyEmailSchema = z.object({ token: tokenSchema });

export const selectInstitutionSchema = z.object({
  institutionId: z.uuid({ error: 'Établissement invalide.' }),
});

export const roleScopeSchema = z.enum(['institution', 'campus', 'department', 'class']);

export const createInvitationSchema = z
  .object({
    email: emailSchema,
    roleId: z.uuid({ error: 'Rôle invalide.' }),
    scopeType: roleScopeSchema.default('institution'),
    scopeId: z.uuid().nullable().optional(),
  })
  .refine((v) => (v.scopeType === 'institution') === !v.scopeId, {
    path: ['scopeId'],
    message: 'La portée doit être précisée (sauf pour tout l’établissement).',
  });
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

export const invitationTokenSchema = tokenSchema;

export const acceptInvitationSchema = z.object({
  token: tokenSchema,
  // Obligatoires seulement si la personne n'a pas encore de compte (vérifié par l'API).
  firstName: personNameSchema.optional(),
  lastName: personNameSchema.optional(),
  password: passwordSchema.optional(),
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

export const requestExceptionalAccessSchema = z.object({
  institutionId: z.uuid({ error: 'Établissement invalide.' }),
  reason: z.string().trim().min(10, 'Le motif doit contenir au moins 10 caractères.').max(1000),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(15, 'Durée minimale : 15 minutes.')
    .max(480, 'Durée maximale : 8 heures.'),
});
export type RequestExceptionalAccessInput = z.infer<typeof requestExceptionalAccessSchema>;

/** États d'une session (renvoyés par GET /auth/me). */
export const SESSION_STATES = [
  'mfa_setup_required',
  'mfa_required',
  'password_change_required',
  'active',
] as const;
export type SessionState = (typeof SESSION_STATES)[number];

export interface MeResponse {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    isPlatformAdmin: boolean;
    mfaEnabled: boolean;
    emailVerified: boolean;
  };
  state: SessionState;
  activeInstitution: InstitutionAccess | null;
  institutions: InstitutionAccess[];
  /** Permissions dans l'établissement actif (et permissions de plateforme du Super Admin). */
  permissions: string[];
  /** Modules désactivés dans l'établissement actif (ou en maintenance) : leurs menus sont masqués. */
  disabledModules: string[];
}

export interface InstitutionAccess {
  id: string;
  name: string;
  slug: string;
  /** member : membre de l'établissement ; exceptional : accès exceptionnel du Super Admin, en lecture seule. */
  access: 'member' | 'exceptional';
  /** Logo, à afficher seulement pour l'établissement actif (la route sert le logo de l'établissement actif). */
  logoUrl: string | null;
  /** Emblème (version carrée du logo), même règle que le logo. */
  emblemUrl: string | null;
  /** Couleurs de la charte (#rrggbb) ; null : couleurs EDUCORE. */
  brand: { primary: string | null; accent: string | null };
  expiresAt?: string;
}

/** Une session ouverte de l'utilisateur connecté (« Mon compte »), tous établissements confondus. */
export interface MySessionDto {
  id: string;
  createdAt: string;
  lastSeenAt: string;
  ip: string | null;
  userAgent: string | null;
  institutionName: string | null;
  current: boolean;
}

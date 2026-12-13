import { z } from 'zod';
import { listQuerySchema } from './pagination';

/** Module 05 : registre des modules, notifications, recherche globale, tableau de bord. */

export const setModuleEnabledSchema = z.object({ enabled: z.boolean() });
export type SetModuleEnabledInput = z.infer<typeof setModuleEnabledSchema>;

export interface InstitutionModuleDto {
  code: string;
  name: string;
  description: string;
  version: string;
  /** Codes des modules requis. */
  dependencies: string[];
  /** maintenance : indisponible sur toute la plateforme, quel que soit le choix de l'établissement. */
  status: 'available' | 'maintenance';
  enabled: boolean;
  /** Module 19 : inclus dans l'offre en cours (ou à la carte) ; null sans abonnement en cours. */
  inPlan: boolean | null;
}

export const notificationListQuerySchema = listQuerySchema.extend({
  unread: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;

export interface NotificationDto {
  id: string;
  category: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationSummary {
  unread: number;
  latest: NotificationDto[];
}

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Saisissez au moins 2 caractères.').max(100),
});

export interface SearchHit {
  id: string;
  title: string;
  subtitle: string | null;
  /** Écran à ouvrir (chemin interne). */
  href: string;
}

export interface SearchGroup {
  /** Ex. « Campus », « Utilisateurs ». */
  label: string;
  hits: SearchHit[];
}

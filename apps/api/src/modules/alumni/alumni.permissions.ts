/**
 * Permissions du module Anciens étudiants (23c, catalogue : packages/permissions, PERMISSIONS.md).
 * `self` et `directory` sont limités par une policy pour les étudiants : il faut un diplôme enregistré, et pour
 * l'annuaire, y figurer soi-même.
 */
export const AlumniPermissions = {
  graduates: 'alumni.graduate.manage',
  offers: 'alumni.offer.manage',
  stats: 'alumni.stats.read',
  self: 'alumni.profile.update_self',
  directory: 'alumni.directory.read',
} as const;

export const AlumniAudit = {
  graduatesConfirmed: 'alumni.graduates.confirmed',
  recordUpdated: 'alumni.record.updated',
  recordRemoved: 'alumni.record.removed',
  imported: 'alumni.import.completed',
  profileSaved: 'alumni.profile.saved',
  consentWithdrawn: 'alumni.profile.consent_withdrawn',
  offerCreated: 'alumni.offer.created',
  offerUpdated: 'alumni.offer.updated',
  offerPublished: 'alumni.offer.published',
  offerClosed: 'alumni.offer.closed',
} as const;

/** Événements métier émis (notifications du module 16). */
export const AlumniEvents = {
  offerPublished: 'alumni.offer_published',
} as const;

export interface OfferPublishedPayload {
  offerId: string;
  title: string;
  kind: string;
  organization: string;
  location: string | null;
  recipientIds: string[];
}

/**
 * Permissions du module 14 (catalogue : packages/permissions, PERMISSIONS.md §3.11). La lecture des factures est
 * « policy » pour l'étudiant et le tuteur : ils ne voient que les leurs, émises.
 */
export const FinancePermissions = {
  structures: 'finance.fee_structure.manage',
  read: 'finance.invoice.read',
  create: 'finance.invoice.create',
  cancel: 'finance.invoice.cancel',
  discountRequest: 'finance.discount.request',
  discountApprove: 'finance.discount.approve',
} as const;

/** Actions du module 14 écrites dans le journal d'audit. */
export const FinanceAudit = {
  settingsUpdated: 'finance.settings.updated',
  feeTypeCreated: 'finance.fee_type.created',
  feeTypeUpdated: 'finance.fee_type.updated',
  structureCreated: 'finance.fee_structure.created',
  structureUpdated: 'finance.fee_structure.updated',
  structureDeleted: 'finance.fee_structure.deleted',
  thirdPartyCreated: 'finance.third_party.created',
  thirdPartyUpdated: 'finance.third_party.updated',
  invoiceCreated: 'finance.invoice.created',
  invoiceUpdated: 'finance.invoice.updated',
  invoiceIssued: 'finance.invoice.issued',
  invoiceCancelled: 'finance.invoice.cancelled',
  creditNoteIssued: 'finance.credit_note.issued',
  discountRequested: 'finance.discount.requested',
  discountApproved: 'finance.discount.approved',
  discountRejected: 'finance.discount.rejected',
  discountCancelled: 'finance.discount.cancelled',
} as const;

/** Événements métier émis (relances et notifications, module 16 ; paiements, module 15). */
export const FinanceEvents = {
  invoiceIssued: 'finance.invoice_issued',
  invoiceCancelled: 'finance.invoice_cancelled',
  creditNoteIssued: 'finance.credit_note_issued',
} as const;

/** Consommateur de students.enrollment_created (idempotence des livraisons). */
export const AUTO_INVOICE_CONSUMER = 'finance.auto_invoice';

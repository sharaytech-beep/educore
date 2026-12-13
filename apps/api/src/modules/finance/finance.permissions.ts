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
  // Module 15
  paymentRead: 'finance.payment.read',
  paymentCreate: 'finance.payment.create',
  paymentCancel: 'finance.payment.cancel',
  payOnline: 'finance.payment.pay_online',
  refundRequest: 'finance.refund.request',
  refundApprove: 'finance.refund.approve',
  cashOperate: 'finance.cash.operate',
  cashSupervise: 'finance.cash.supervise',
  debtRead: 'finance.debt.read',
  reminderSend: 'finance.reminder.send',
  reportRead: 'finance.report.read',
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
  // Module 15
  paymentMethodCreated: 'finance.payment_method.created',
  paymentMethodUpdated: 'finance.payment_method.updated',
  paymentRecorded: 'finance.payment.recorded',
  paymentCancelled: 'finance.payment.cancelled',
  paymentDeclared: 'finance.payment_declaration.submitted',
  paymentDeclarationApproved: 'finance.payment_declaration.approved',
  paymentDeclarationRejected: 'finance.payment_declaration.rejected',
  creditAllocated: 'finance.credit.allocated',
  refundRequested: 'finance.refund.requested',
  refundApproved: 'finance.refund.approved',
  refundRejected: 'finance.refund.rejected',
  refundPaid: 'finance.refund.paid',
  refundCancelled: 'finance.refund.cancelled',
  cashRegisterCreated: 'finance.cash_register.created',
  cashRegisterUpdated: 'finance.cash_register.updated',
  cashOpened: 'finance.cash.opened',
  cashExpense: 'finance.cash.expense',
  cashClosed: 'finance.cash.closed',
  reminderSent: 'finance.reminder.sent',
  onlinePaymentConfirmed: 'finance.online_payment.confirmed',
} as const;

/** Événements métier émis (relances et notifications, module 16 ; paiements, module 15). */
export const FinanceEvents = {
  invoiceIssued: 'finance.invoice_issued',
  invoiceCancelled: 'finance.invoice_cancelled',
  creditNoteIssued: 'finance.credit_note_issued',
  // Module 15
  paymentReceived: 'finance.payment_received',
  paymentCancelled: 'finance.payment_cancelled',
  invoicePaid: 'finance.invoice_paid',
  /** Échéance constatée en retard (une fois par échéance) : relances et notifications du module 16. */
  paymentOverdue: 'finance.payment_overdue',
  refundPaid: 'finance.refund_paid',
  /** Déclaration Mobile Money refusée (D-91) : l'étudiant et ses tuteurs sont prévenus avec le motif. */
  paymentDeclarationRejected: 'finance.payment_declaration_rejected',
} as const;

/** Consommateur de students.enrollment_created (idempotence des livraisons). */
export const AUTO_INVOICE_CONSUMER = 'finance.auto_invoice';

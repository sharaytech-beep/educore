'use client';

import {
  DISCOUNT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  type DiscountStatus,
  type InvoiceStatus,
} from '@educore/validation';
import {
  AlarmClock,
  BadgePercent,
  BarChart3,
  Building,
  FileText,
  Landmark,
  Settings2,
  Smartphone,
  Table2,
  Undo2,
  Wallet,
} from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';

const INVOICE_TONES: Record<InvoiceStatus, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> =
  {
    draft: 'neutral',
    issued: 'info',
    partially_paid: 'warning',
    overdue: 'danger',
    paid: 'success',
    cancelled: 'neutral',
  };

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <Badge tone={INVOICE_TONES[status]}>{INVOICE_STATUS_LABELS[status]}</Badge>;
}

const DISCOUNT_TONES: Record<DiscountStatus, 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function DiscountStatusBadge({ status }: { status: DiscountStatus }) {
  return <Badge tone={DISCOUNT_TONES[status]}>{DISCOUNT_STATUS_LABELS[status]}</Badge>;
}

/** Date AAAA-MM-JJ au format jj/mm/aaaa. */
export const frDay = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';

/** Saisie d'un montant FCFA : chiffres seulement (les espaces de lecture sont retirés). */
export const parseFcfa = (v: string) => {
  const digits = v.replace(/[\s\u202f\u00a0]/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
};

export function FinanceTabs() {
  const canCreate = useCan('finance.invoice.create');
  const canDiscounts = useCan('finance.discount.request');
  const canStructures = useCan('finance.fee_structure.manage');
  const canPayments = useCan('finance.payment.read');
  const canReview = useCan('finance.payment.create');
  const canCash = useCan('finance.cash.operate');
  const canSupervise = useCan('finance.cash.supervise');
  const canDebts = useCan('finance.debt.read');
  const canRefunds = useCan('finance.refund.request');
  const canReports = useCan('finance.report.read');
  return (
    <SectionTabs
      label="Sections des finances"
      tabs={[
        { href: '/finances', label: 'Factures', icon: FileText },
        ...(canPayments ? [{ href: '/finances/paiements', label: 'Paiements', icon: Wallet }] : []),
        ...(canReview
          ? [
              {
                href: '/finances/paiements-declares',
                label: 'Paiements déclarés',
                icon: Smartphone,
              },
            ]
          : []),
        ...(canCash || canSupervise
          ? [{ href: '/finances/caisse', label: 'Caisse', icon: Landmark }]
          : []),
        ...(canDebts ? [{ href: '/finances/impayes', label: 'Impayés', icon: AlarmClock }] : []),
        ...(canRefunds
          ? [{ href: '/finances/remboursements', label: 'Remboursements', icon: Undo2 }]
          : []),
        ...(canReports ? [{ href: '/finances/tableaux', label: 'Tableaux', icon: BarChart3 }] : []),
        ...(canDiscounts
          ? [{ href: '/finances/remises', label: 'Remises et bourses', icon: BadgePercent }]
          : []),
        ...(canCreate
          ? [{ href: '/finances/grilles', label: 'Grilles tarifaires', icon: Table2 }]
          : []),
        ...(canCreate
          ? [{ href: '/finances/tiers-payeurs', label: 'Tiers payeurs', icon: Building }]
          : []),
        ...(canStructures
          ? [{ href: '/finances/reglages', label: 'Réglages', icon: Settings2 }]
          : []),
      ]}
    />
  );
}

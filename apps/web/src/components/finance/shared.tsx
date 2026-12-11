'use client';

import {
  DISCOUNT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  type DiscountStatus,
  type InvoiceStatus,
} from '@educore/validation';
import { BadgePercent, Building, FileText, Settings2, Table2 } from 'lucide-react';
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
  return (
    <SectionTabs
      label="Sections des finances"
      tabs={[
        { href: '/finances', label: 'Factures', icon: FileText },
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

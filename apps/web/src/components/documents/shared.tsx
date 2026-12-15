'use client';

import {
  DOCUMENT_REQUEST_STATUS_LABELS,
  GENERATED_DOCUMENT_STATUS_LABELS,
  STUDENT_DOCUMENT_LABELS,
  type DocumentRequestStatus,
  type GeneratedDocumentStatus,
} from '@educore/validation';
import { CreditCard, FileStack, Inbox, LayoutTemplate } from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';

export function DocumentsTabs() {
  const canRead = useCan('documents.document.read');
  const canRequest = useCan('documents.request.create');
  const canCards = useCan('documents.card.generate');
  const canTemplates = useCan('documents.template.manage');
  return (
    <SectionTabs
      label="Sections des documents"
      tabs={[
        ...(canRead ? [{ href: '/documents', label: 'Documents émis', icon: FileStack }] : []),
        ...(canRequest ? [{ href: '/documents/demandes', label: 'Demandes', icon: Inbox }] : []),
        ...(canCards ? [{ href: '/documents/cartes', label: 'Cartes', icon: CreditCard }] : []),
        ...(canTemplates
          ? [{ href: '/documents/modeles', label: 'Modèles', icon: LayoutTemplate }]
          : []),
      ]}
    />
  );
}

const STATUS_TONES: Record<GeneratedDocumentStatus, 'success' | 'neutral' | 'danger'> = {
  valid: 'success',
  expired: 'neutral',
  revoked: 'danger',
};

export function DocumentStatusBadge({ status }: { status: GeneratedDocumentStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{GENERATED_DOCUMENT_STATUS_LABELS[status]}</Badge>;
}

const REQUEST_TONES: Record<DocumentRequestStatus, 'warning' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export function RequestStatusBadge({ status }: { status: DocumentRequestStatus }) {
  return <Badge tone={REQUEST_TONES[status]}>{DOCUMENT_REQUEST_STATUS_LABELS[status]}</Badge>;
}

/** Libellé d'un type de document (clé de modèle), y compris les lettres du module 06. */
export function documentKindLabel(key: string): string {
  const known: Record<string, string> = {
    ...STUDENT_DOCUMENT_LABELS,
    'admissions.admission': 'Lettre d’admission',
    'admissions.refusal': 'Lettre de refus',
    'deliberations.transcript_components': 'Relevé de notes',
    'deliberations.transcript_ranks': 'Relevé de notes (rangs)',
    'deliberations.transcript_summary': 'Bulletin de notes',
    'deliberations.attestation': 'Attestation de réussite',
    'deliberations.diploma': 'Diplôme',
    'deliberations.minutes': 'Procès-verbal de délibération',
  };
  return known[key] ?? key;
}

export function frDateTime(iso: string): string {
  return new Date(iso).toLocaleString('fr-SN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Dakar',
  });
}

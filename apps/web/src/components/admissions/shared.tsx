'use client';

import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  CAMPAIGN_STATUS_LABELS,
  type AcademicTreeDegree,
  type ApplicationStatus,
  type CampaignStatus,
} from '@educore/validation';
import { ClipboardList, FileCheck2, Megaphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';
import { useApi } from '@/lib/use-api';

export function AdmissionsTabs() {
  return (
    <SectionTabs
      label="Sections des admissions"
      tabs={[
        { href: '/admissions', label: 'Candidatures', icon: ClipboardList },
        { href: '/admissions/campagnes', label: 'Campagnes', icon: Megaphone },
        { href: '/admissions/pieces', label: 'Pièces exigées', icon: FileCheck2 },
      ]}
    />
  );
}

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  return <Badge tone={APPLICATION_STATUS_TONES[status]}>{APPLICATION_STATUS_LABELS[status]}</Badge>;
}

const CAMPAIGN_TONES: Record<CampaignStatus, 'neutral' | 'success' | 'warning' | 'info'> = {
  draft: 'neutral',
  published: 'success',
  closed: 'warning',
  archived: 'neutral',
};

export function CampaignStatusBadge({ status, open }: { status: CampaignStatus; open?: boolean }) {
  if (status === 'published' && open === false)
    return <Badge tone="info">Publiée (hors dates)</Badge>;
  return <Badge tone={CAMPAIGN_TONES[status]}>{CAMPAIGN_STATUS_LABELS[status]}</Badge>;
}

/** Montant FCFA reçu en texte (D-14) : « 25 000 FCFA ». */
export function fcfa(value: string | number): string {
  const n = typeof value === 'string' ? Number(value) : value;
  return `${n.toLocaleString('fr-SN').replace(/\u202f|\u00a0/g, ' ')} FCFA`;
}

/** Formations actives et leurs niveaux, pour les listes de choix. */
export function useProgramOptions() {
  const { data } = useApi<AcademicTreeDegree[]>('/academics/tree');
  return (data ?? []).flatMap((d) =>
    d.programs.map((p) => ({
      id: p.id,
      name: p.name,
      degreeName: d.name,
      levels: p.levels,
    })),
  );
}

export function frDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-SN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Dakar',
  });
}

export function TextArea({
  label,
  value,
  onChange,
  error,
  rows = 4,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  rows?: number;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-navy">{label}</span>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 ${error ? 'border-danger' : 'border-line'}`}
      />
      {error ? (
        <span className="block text-sm text-danger">{error}</span>
      ) : hint ? (
        <span className="block text-sm text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

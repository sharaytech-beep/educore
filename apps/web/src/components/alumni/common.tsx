'use client';

import {
  ALUMNI_OFFER_STATUS_LABELS,
  ALUMNI_SITUATION_LABELS,
  type AlumniOfferStatusKey,
  type AlumniOverviewDto,
  type AlumniSituationKey,
} from '@educore/validation';
import {
  BarChart3,
  BookUser,
  Briefcase,
  GraduationCap,
  LayoutDashboard,
  UserCheck,
} from 'lucide-react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { SectionTabs } from '@/components/ui/section-tabs';
import { useApi } from '@/lib/use-api';

/** Date AAAA-MM-JJ affichée à la française : « 12/12/2026 ». */
export function frDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const OFFER_TONES: Record<AlumniOfferStatusKey, 'neutral' | 'success' | 'info'> = {
  draft: 'neutral',
  published: 'success',
  closed: 'info',
};
export function OfferStatusBadge({ status }: { status: AlumniOfferStatusKey }) {
  return <Badge tone={OFFER_TONES[status]}>{ALUMNI_OFFER_STATUS_LABELS[status]}</Badge>;
}

const SITUATION_TONES: Record<AlumniSituationKey, 'success' | 'info' | 'warning' | 'neutral'> = {
  employed: 'success',
  self_employed: 'success',
  job_seeking: 'warning',
  further_studies: 'info',
  other: 'neutral',
};
export function SituationBadge({ situation }: { situation: AlumniSituationKey | null }) {
  if (!situation) return null;
  return <Badge tone={SITUATION_TONES[situation]}>{ALUMNI_SITUATION_LABELS[situation]}</Badge>;
}

/** Onglets du back-office des anciens, selon les droits. */
export function AlumniTabs() {
  const graduates = useCan('alumni.graduate.manage');
  const stats = useCan('alumni.stats.read');
  const directory = useCan('alumni.directory.read');
  const tabs = [
    { href: '/anciens', label: 'Vue d’ensemble', icon: LayoutDashboard },
    ...(graduates
      ? [
          { href: '/anciens/a-diplomer', label: 'À diplômer', icon: UserCheck },
          { href: '/anciens/diplomes', label: 'Diplômés', icon: GraduationCap },
        ]
      : []),
    { href: '/anciens/offres', label: 'Offres', icon: Briefcase },
    ...(directory ? [{ href: '/anciens/annuaire', label: 'Annuaire', icon: BookUser }] : []),
    ...(stats ? [{ href: '/anciens/statistiques', label: 'Insertion', icon: BarChart3 }] : []),
  ];
  return <SectionTabs tabs={tabs} label="Anciens étudiants" />;
}

/** Formations et années connues (filtres). */
export function useAlumniOverview() {
  return useApi<AlumniOverviewDto>('/alumni/overview');
}

'use client';

import {
  Blocks,
  Building2,
  CalendarDays,
  DoorOpen,
  Hash,
  PenLine,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import { useMe } from '@/components/providers/me-provider';
import { SectionTabs } from '@/components/ui/section-tabs';
import { visibleTabs } from '@/lib/institution-tabs';

const ICONS: Record<string, typeof Settings2> = {
  '/etablissement/parametres': Settings2,
  '/etablissement/campus': Building2,
  '/etablissement/salles': DoorOpen,
  '/etablissement/annees': CalendarDays,
  '/etablissement/signataires': PenLine,
  '/etablissement/numerotation': Hash,
  '/etablissement/modules': Blocks,
  '/etablissement/acces-exceptionnels': ShieldAlert,
};

export function InstitutionTabs() {
  const me = useMe();
  return (
    <SectionTabs
      label="Sections de l’établissement"
      tabs={visibleTabs(me.permissions).map((t) => ({
        href: t.href,
        label: t.label,
        icon: ICONS[t.href] ?? Settings2,
      }))}
    />
  );
}

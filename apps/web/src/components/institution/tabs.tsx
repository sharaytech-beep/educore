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
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '@/components/providers/me-provider';
import { visibleTabs } from '@/lib/institution-tabs';
import { cn } from '@/lib/utils';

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
  const pathname = usePathname();
  const tabs = visibleTabs(me.permissions);
  return (
    <nav
      className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-card"
      aria-label="Sections de l’établissement"
    >
      {tabs.map((tab) => {
        const active = pathname.startsWith(tab.href);
        const Icon = ICONS[tab.href] ?? Settings2;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted hover:bg-surface hover:text-navy',
            )}
          >
            <Icon className="size-4" aria-hidden />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

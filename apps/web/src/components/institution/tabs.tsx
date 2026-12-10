'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '@/components/providers/me-provider';
import { visibleTabs } from '@/lib/institution-tabs';
import { cn } from '@/lib/utils';

export function InstitutionTabs() {
  const me = useMe();
  const pathname = usePathname();
  const tabs = visibleTabs(me.permissions);
  return (
    <nav className="flex gap-1 overflow-x-auto border-b" aria-label="Sections de l’établissement">
      {tabs.map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium',
              active
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-navy',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/** Onglets d'une section ; l'onglet actif est celui dont le chemin correspond le plus précisément. */
export function SectionTabs({
  tabs,
  label,
}: {
  tabs: Array<{ href: string; label: string; icon: LucideIcon }>;
  label: string;
}) {
  const pathname = usePathname();
  const active = tabs
    .filter((t) => pathname === t.href || pathname.startsWith(`${t.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav
      className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1 shadow-card"
      aria-label={label}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === active ? 'page' : undefined}
          className={cn(
            'flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors',
            tab.href === active
              ? 'bg-primary text-white shadow-sm'
              : 'text-muted hover:bg-surface hover:text-navy',
          )}
        >
          <tab.icon className="size-4" aria-hidden />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

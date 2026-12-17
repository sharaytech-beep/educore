'use client';

import { Menu as MenuIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '@/components/providers/me-provider';
import { visibleNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './sidebar';

/** Écrans proposés dans la barre du bas, par ordre de priorité ; seuls les quatre premiers accessibles s'affichent. */
const SHORTCUTS: Array<{ href: string; label: string }> = [
  { href: '/', label: 'Accueil' },
  { href: '/etudiants', label: 'Étudiants' },
  { href: '/finances', label: 'Finances' },
  { href: '/notes', label: 'Notes' },
  { href: '/admissions', label: 'Admissions' },
  { href: '/emplois-du-temps', label: 'Planning' },
  { href: '/presences', label: 'Présences' },
  { href: '/communication', label: 'Messages' },
  { href: '/mon-compte', label: 'Compte' },
];

/** Téléphone : les écrans les plus utilisés à portée de pouce, « Menu » ouvre tout le reste. */
export function MobileNav({ onOpenMenu }: { onOpenMenu: () => void }) {
  const me = useMe();
  const pathname = usePathname();
  const items = visibleNav(me.permissions, me.disabledModules).flatMap((g) => g.items);
  const tabs = SHORTCUTS.flatMap((s) => {
    const item = items.find((i) => i.href === s.href);
    return item ? [{ ...s, Icon: NAV_ICONS[item.icon] }] : [];
  }).slice(0, 4);
  const tab = 'flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium';

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
      aria-label="Accès rapide"
    >
      {tabs.map(({ href, label, Icon }) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(tab, active ? 'text-primary' : 'text-muted')}
          >
            <span className={cn('rounded-full px-4 py-1', active && 'bg-primary-light')}>
              <Icon className="size-5" aria-hidden />
            </span>
            {label}
          </Link>
        );
      })}
      <button type="button" onClick={onOpenMenu} className={cn(tab, 'text-muted')}>
        <span className="px-4 py-1">
          <MenuIcon className="size-5" aria-hidden />
        </span>
        Menu
      </button>
    </nav>
  );
}

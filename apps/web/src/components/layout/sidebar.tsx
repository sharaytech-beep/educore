'use client';

import {
  Briefcase,
  Stethoscope,
  Wallet,
  BookOpen,
  ClipboardCheck,
  Building2,
  ChevronsLeft,
  CircleHelp,
  FileBadge,
  FileText,
  CalendarDays,
  UserCheck,
  Gavel,
  NotebookPen,
  Presentation,
  GraduationCap,
  LayoutDashboard,
  Library,
  Megaphone,
  ScrollText,
  ShieldCheck,
  UserCircle,
  BarChart3,
  Users,
  X,
  ServerCog,
  Contact,
  Palmtree,
  TriangleAlert,
  Warehouse,
  Award,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '@/components/providers/me-provider';
import { visibleNav, type NavIcon } from '@/lib/nav';
import { EducoreMark } from '@/components/ui/educore-mark';
import { cn } from '@/lib/utils';

export const NAV_ICONS: Record<NavIcon, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  institution: Building2,
  users: Users,
  roles: ShieldCheck,
  audit: ScrollText,
  account: UserCircle,
  academics: BookOpen,
  admissions: ClipboardCheck,
  students: GraduationCap,
  documents: FileBadge,
  teachers: Presentation,
  schedules: CalendarDays,
  attendance: UserCheck,
  grades: NotebookPen,
  deliberations: Gavel,
  transcripts: FileText,
  finance: Wallet,
  communication: Megaphone,
  reports: BarChart3,
  library: Library,
  internships: Briefcase,
  clinical: Stethoscope,
  platform: ServerCog,
  hr: Contact,
  leave: Palmtree,
  facilities: Warehouse,
  alumni: Award,
  incident: TriangleAlert,
  help: CircleHelp,
};

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onCloseMobile,
}: {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const me = useMe();
  const pathname = usePathname();
  const groups = visibleNav(me.permissions, me.disabledModules);
  const institution = me.activeInstitution;
  // Entrée active : celle dont le chemin correspond le plus précisément (/utilisateurs/roles plutôt que /utilisateurs).
  const activeHref = groups
    .flatMap((g) => g.items.map((i) => i.href))
    .filter((href) =>
      href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`),
    )
    .sort((a, b) => b.length - a.length)[0];
  const isActive = (href: string) => href === activeHref;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-navy/50 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#D1D5DB] bg-[#E5E7EB] text-black transition-all duration-200',
          collapsed ? 'lg:w-[72px]' : 'lg:w-64',
          'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
        aria-label="Navigation principale"
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-black/10 px-4">
          {institution?.emblemUrl ? (
            // Emblème de l'établissement à la place de l'icône EDUCORE (servi par l'API après contrôle d'accès).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={institution.emblemUrl}
              alt={`Emblème de ${institution.name}`}
              className="size-10 shrink-0 rounded-lg bg-white object-contain p-0.5 shadow-sm ring-1 ring-black/10"
            />
          ) : (
            <EducoreMark className="size-9 shrink-0" />
          )}
          <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
            <p className="text-sm font-bold tracking-[0.2em]">EDUCORE</p>
            <p className="truncate text-[11px] text-black/60">Gestion d’établissement</p>
          </div>
          <button
            type="button"
            className="rounded p-1 text-black/60 hover:bg-black/5 lg:hidden"
            onClick={onCloseMobile}
            aria-label="Fermer le menu"
          >
            <X className="size-5" />
          </button>
        </div>

        {institution && (
          <div className={cn('shrink-0 px-3 pt-4', collapsed && 'lg:hidden')}>
            <div className="flex h-20 items-center justify-center overflow-hidden rounded-xl border-b-4 border-accent bg-white px-3 py-2 shadow-sm">
              {institution.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- logo servi par l'API après contrôle d'accès
                <img
                  src={institution.logoUrl}
                  alt={`Logo de ${institution.name}`}
                  className="max-h-16 max-w-full object-contain"
                />
              ) : (
                <span className="text-center text-sm font-semibold leading-tight text-navy">
                  {institution.name}
                </span>
              )}
            </div>
          </div>
        )}

        <nav className="scroll-brand flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {groups.map((group) => (
            <div key={group.label}>
              <p
                className={cn(
                  'mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-black/50',
                  collapsed && 'lg:hidden',
                )}
              >
                {group.label}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = NAV_ICONS[item.icon];
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onCloseMobile}
                        title={collapsed ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          active
                            ? 'bg-white font-semibold text-black shadow-sm'
                            : 'text-black hover:bg-black/5',
                          collapsed && 'lg:justify-center lg:px-0',
                        )}
                      >
                        {active && (
                          <span
                            className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-accent"
                            aria-hidden
                          />
                        )}
                        <Icon className="size-[18px] shrink-0 text-[#670CD7]" aria-hidden />
                        <span className={cn(collapsed && 'lg:hidden')}>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="hidden shrink-0 border-t border-black/10 p-3 lg:block">
          <button
            type="button"
            onClick={onToggle}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-black/70 hover:bg-black/5 hover:text-black"
            aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}
          >
            <ChevronsLeft
              className={cn('size-[18px] transition-transform', collapsed && 'rotate-180')}
              aria-hidden
            />
            <span className={cn(collapsed && 'hidden')}>Replier le menu</span>
          </button>
        </div>
      </aside>
    </>
  );
}

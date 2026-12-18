'use client';

import { PORTAL_HOMES, type PortalChildDto, type PortalMeDto } from '@educore/validation';
import {
  Briefcase,
  BookOpen,
  ChevronLeft,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Home,
  LayoutDashboard,
  Library,
  LogOut,
  Mail,
  MessageSquareWarning,
  Megaphone,
  MoreHorizontal,
  UserCircle,
  UserRound,
  Users,
  Wallet,
  Award,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { NotificationBell } from '@/components/layout/notification-bell';
import { useMe } from '@/components/providers/me-provider';
import { Menu, MenuItem } from '@/components/ui/menu';
import { ToastProvider } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { brandStyle } from '@/lib/theme';
import { EducoreMark } from '@/components/ui/educore-mark';
import { cn } from '@/lib/utils';
import { BottomSheet, PullToRefresh } from './app-chrome';

export type PortalKind = 'student' | 'teacher' | 'guardian';

const PORTAL_HOME: Record<PortalKind, string> = PORTAL_HOMES;

const PORTAL_LABELS: Record<PortalKind, string> = {
  student: 'Espace étudiant',
  teacher: 'Espace enseignant',
  guardian: 'Espace parent',
};

interface Tab {
  label: string;
  /** Libellé de la barre du bas, quand l'intitulé ne tient pas sur une ligne. */
  short?: string;
  href: string;
  icon: ReactNode;
  /** Onglet principal : dans la barre du bas sur mobile (les autres vont dans « Plus »). */
  primary?: boolean;
}

const icon = (Icon: typeof Home) => <Icon className="size-5" aria-hidden />;

const TABS: Record<PortalKind, Tab[]> = {
  student: [
    { label: 'Accueil', href: '/etudiant', icon: icon(Home), primary: true },
    {
      label: 'Emploi du temps',
      short: 'Planning',
      href: '/etudiant/emploi-du-temps',
      icon: icon(CalendarDays),
      primary: true,
    },
    { label: 'Notes', href: '/etudiant/notes', icon: icon(GraduationCap), primary: true },
    { label: 'Finances', href: '/etudiant/finances', icon: icon(Wallet), primary: true },
    { label: 'Cours', href: '/etudiant/cours', icon: icon(BookOpen) },
    { label: 'Stages', href: '/etudiant/stages', icon: icon(Briefcase) },
    { label: 'Bibliothèque', href: '/etudiant/bibliotheque', icon: icon(Library) },
    { label: 'Absences', href: '/etudiant/absences', icon: icon(ClipboardCheck) },
    { label: 'Documents', href: '/etudiant/documents', icon: icon(FileText) },
    { label: 'Mon profil', href: '/etudiant/profil', icon: icon(UserRound) },
  ],
  teacher: [
    { label: 'Accueil', href: '/enseignant', icon: icon(Home), primary: true },
    {
      label: 'Emploi du temps',
      short: 'Planning',
      href: '/enseignant/emploi-du-temps',
      icon: icon(CalendarDays),
      primary: true,
    },
    { label: 'Classes', href: '/enseignant/classes', icon: icon(Users), primary: true },
    { label: 'Supports', href: '/enseignant/cours', icon: icon(BookOpen), primary: true },
    {
      label: 'Réclamations',
      href: '/enseignant/reclamations',
      icon: icon(MessageSquareWarning),
    },
    { label: 'Stages', href: '/enseignant/stages', icon: icon(Briefcase) },
    { label: 'Bibliothèque', href: '/enseignant/bibliotheque', icon: icon(Library) },
  ],
  guardian: [
    { label: 'Accueil', href: '/parent', icon: icon(Home), primary: true },
    { label: 'Notes', href: '/parent/notes', icon: icon(GraduationCap), primary: true },
    { label: 'Absences', href: '/parent/absences', icon: icon(ClipboardCheck), primary: true },
    { label: 'Finances', href: '/parent/finances', icon: icon(Wallet), primary: true },
    { label: 'Documents', href: '/parent/documents', icon: icon(FileText) },
  ],
};

/** Liens communs à tous les portails (écrans partagés avec le back-office). */
const COMMON: Tab[] = [
  { label: 'Messages', href: '/communication/messages', icon: icon(Mail) },
  { label: 'Annonces', href: '/communication', icon: icon(Megaphone) },
  { label: 'Mon compte', href: '/mon-compte', icon: icon(UserCircle) },
];

const PortalContext = createContext<{ kind: PortalKind; me: PortalMeDto } | null>(null);

export function usePortal(): { kind: PortalKind; me: PortalMeDto } {
  const value = useContext(PortalContext);
  if (!value) throw new Error('usePortal() doit être utilisé sous <PortalShell>.');
  return value;
}

/**
 * Cadre des portails (prompt 17) : pensé d'abord pour le téléphone. En-tête compact (établissement, notifications,
 * compte), barre d'onglets fixée en bas sur mobile, menu à gauche sur grand écran (comme le back-office).
 */
export function PortalShell({
  kind,
  portal,
  children,
}: {
  kind: PortalKind;
  portal: PortalMeDto;
  children: ReactNode;
}) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const institution = me.activeInstitution;
  const staff = portal.staff;
  const [moreOpen, setMoreOpen] = useState(false);
  // Espace anciens (module 23c) : seulement pour un étudiant diplômé.
  const tabs: Tab[] =
    kind === 'student' && portal.student?.graduated
      ? [
          ...TABS.student.slice(0, -1),
          { label: 'Anciens', href: '/etudiant/anciens', icon: icon(Award) },
          ...TABS.student.slice(-1),
        ]
      : TABS[kind];
  // Parent : l'enfant choisi suit la navigation d'un onglet à l'autre.
  const child = kind === 'guardian' ? params.get('enfant') : null;
  const withChild = (href: string) =>
    child && href.startsWith('/parent') ? `${href}?enfant=${child}` : href;
  const active = (href: string) =>
    href === PORTAL_HOME[kind] ? pathname === href : pathname.startsWith(href);
  const secondary = [...tabs.filter((t) => !t.primary), ...COMMON];
  const isHome = pathname === PORTAL_HOME[kind];
  // Titre de l'écran sur téléphone : la rubrique la plus précise qui correspond à l'adresse.
  const current = [...tabs, ...COMMON]
    .filter((t) => t.href !== PORTAL_HOME[kind] && pathname.startsWith(t.href))
    .sort((a, b) => b.href.length - a.href.length)[0];

  function back() {
    if (window.history.length > 1) router.back();
    else router.push(withChild(PORTAL_HOME[kind]));
  }

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' });
    router.replace('/connexion');
    router.refresh();
  }

  return (
    <div
      style={brandStyle(institution?.brand)}
      className="app-portal min-h-screen bg-surface text-navy"
    >
      <ToastProvider>
        <PortalContext.Provider value={{ kind, me: portal }}>
          {/* Grand écran : menu à gauche, comme le back-office. */}
          <aside
            className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[#D1D5DB] bg-[#E5E7EB] text-black md:flex"
            aria-label={PORTAL_LABELS[kind]}
          >
            <div className="flex h-16 shrink-0 items-center gap-3 border-b border-black/10 px-4">
              <EducoreMark className="size-9 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold tracking-[0.2em]">EDUCORE</p>
                <p className="truncate text-[11px] text-black/60">{PORTAL_LABELS[kind]}</p>
              </div>
            </div>
            {institution && (
              <div className="shrink-0 px-3 pt-4">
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
              {[
                { label: PORTAL_LABELS[kind], items: tabs },
                { label: 'Communication', items: COMMON },
              ].map((group) => (
                <div key={group.label}>
                  <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-black/50">
                    {group.label}
                  </p>
                  <ul className="space-y-1">
                    {group.items.map((t) => (
                      <li key={t.href}>
                        <Link
                          href={withChild(t.href)}
                          aria-current={active(t.href) ? 'page' : undefined}
                          className={cn(
                            'relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-[#670CD7]',
                            active(t.href)
                              ? 'bg-white font-semibold text-black shadow-sm'
                              : 'text-black hover:bg-black/5',
                          )}
                        >
                          {active(t.href) && (
                            <span
                              className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-accent"
                              aria-hidden
                            />
                          )}
                          {t.icon}
                          <span>{t.label}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="shrink-0 border-t border-black/10 p-3">
              <button
                type="button"
                onClick={() => void logout()}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-black/70 hover:bg-black/5 hover:text-black"
              >
                <LogOut className="size-[18px]" aria-hidden />
                Se déconnecter
              </button>
            </div>
          </aside>

          <div className="md:pl-64">
            <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
              <span
                className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-primary to-accent"
                aria-hidden
              />
              <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16 md:px-8">
                {/* Téléphone, hors accueil : retour et titre de l'écran, comme dans une application. */}
                {!isHome && (
                  <div className="flex min-w-0 flex-1 items-center gap-1 md:hidden">
                    <button
                      type="button"
                      onClick={back}
                      aria-label="Retour"
                      className="app-press -ml-2 flex size-10 shrink-0 items-center justify-center rounded-full text-navy active:bg-surface"
                    >
                      <ChevronLeft className="size-6" />
                    </button>
                    <span className="truncate text-[17px] font-semibold text-navy">
                      {current?.label ?? PORTAL_LABELS[kind]}
                    </span>
                  </div>
                )}
                <Link
                  href={PORTAL_HOME[kind]}
                  className={cn(
                    'min-w-0 flex-1 items-center gap-2.5',
                    isHome ? 'flex' : 'hidden md:flex',
                  )}
                >
                  {institution?.emblemUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={institution.emblemUrl}
                      alt=""
                      className="size-9 shrink-0 rounded-lg object-contain"
                    />
                  ) : (
                    <EducoreMark className="size-9 shrink-0" />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">
                      {institution?.name ?? 'EDUCORE'}
                    </span>
                    <span className="block truncate text-xs text-muted">{PORTAL_LABELS[kind]}</span>
                  </span>
                </Link>
                <NotificationBell />
                <Menu
                  label="Mon compte"
                  trigger={() => (
                    <span className="flex size-9 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary">
                      {`${me.user.firstName.charAt(0)}${me.user.lastName.charAt(0)}`.toUpperCase()}
                    </span>
                  )}
                >
                  {(close) => (
                    <>
                      <p className="px-2.5 pb-1.5 pt-1 text-xs text-muted">
                        {me.user.firstName} {me.user.lastName}
                      </p>
                      {portal.portals
                        .filter((p) => p !== kind)
                        .map((p) => (
                          <MenuItem
                            key={p}
                            icon={<Users className="size-4" />}
                            onClick={() => {
                              close();
                              router.push(PORTAL_HOME[p]);
                            }}
                          >
                            {PORTAL_LABELS[p]}
                          </MenuItem>
                        ))}
                      {staff && (
                        <MenuItem
                          icon={<LayoutDashboard className="size-4" />}
                          onClick={() => {
                            close();
                            router.push('/');
                          }}
                        >
                          Back-office
                        </MenuItem>
                      )}
                      <MenuItem
                        icon={<UserCircle className="size-4" />}
                        onClick={() => {
                          close();
                          router.push('/mon-compte');
                        }}
                      >
                        Mon compte
                      </MenuItem>
                      <MenuItem
                        icon={<LogOut className="size-4" />}
                        onClick={() => {
                          close();
                          void logout();
                        }}
                      >
                        Se déconnecter
                      </MenuItem>
                    </>
                  )}
                </Menu>
              </div>
            </header>

            <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">
              <div key={pathname} className="app-page">
                {children}
              </div>
            </main>
            <PullToRefresh />
          </div>

          {/* Mobile : barre d'onglets fixée en bas (onglet actif sur une pastille), « Plus » ouvre un panneau. */}
          <nav
            className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
            aria-label={`${PORTAL_LABELS[kind]} (mobile)`}
          >
            <div className="flex px-1 pt-1.5 pb-1">
              {tabs
                .filter((t) => t.primary)
                .map((t) => (
                  <Link
                    key={t.href}
                    href={withChild(t.href)}
                    onClick={() => setMoreOpen(false)}
                    aria-current={active(t.href) ? 'page' : undefined}
                    className={cn(
                      'app-press flex min-w-0 flex-1 flex-col items-center gap-1 text-[11px]',
                      active(t.href) ? 'font-semibold text-primary' : 'font-medium text-muted',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-8 w-14 items-center justify-center rounded-full transition-colors',
                        active(t.href) && 'bg-primary-light',
                      )}
                    >
                      {t.icon}
                    </span>
                    <span className="truncate">{t.short ?? t.label}</span>
                  </Link>
                ))}
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={moreOpen}
                className={cn(
                  'app-press flex min-w-0 flex-1 flex-col items-center gap-1 text-[11px]',
                  moreOpen || secondary.some((t) => active(t.href))
                    ? 'font-semibold text-primary'
                    : 'font-medium text-muted',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-14 items-center justify-center rounded-full transition-colors',
                    (moreOpen || secondary.some((t) => active(t.href))) && 'bg-primary-light',
                  )}
                >
                  <MoreHorizontal className="size-5" aria-hidden />
                </span>
                Plus
              </button>
            </div>
          </nav>

          <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Tous les services">
            <div className="mb-4 flex items-center gap-3 rounded-2xl bg-surface p-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                {`${me.user.firstName.charAt(0)}${me.user.lastName.charAt(0)}`.toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-navy">
                  {me.user.firstName} {me.user.lastName}
                </span>
                <span className="block truncate text-xs text-muted">
                  {institution?.name ?? PORTAL_LABELS[kind]}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-4 gap-x-2 gap-y-4">
              {secondary.map((t) => (
                <Link
                  key={t.href}
                  href={withChild(t.href)}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active(t.href) ? 'page' : undefined}
                  className="app-press flex flex-col items-center gap-1.5 text-center text-[11px] leading-tight font-medium text-navy"
                >
                  <span
                    className={cn(
                      'flex size-12 items-center justify-center rounded-2xl [&_svg]:size-[22px]',
                      active(t.href) ? 'bg-primary text-white' : 'bg-primary-light text-primary',
                    )}
                  >
                    {t.icon}
                  </span>
                  {t.label}
                </Link>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                void logout();
              }}
              className="app-press mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-line py-3 text-sm font-medium text-danger"
            >
              <LogOut className="size-4" aria-hidden />
              Se déconnecter
            </button>
          </BottomSheet>
        </PortalContext.Provider>
      </ToastProvider>
    </div>
  );
}

/** Titre de page des portails. */
export function PortalTitle({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="mb-4 md:mb-5">
      {/* Téléphone : le titre est déjà dans la barre du haut ; il reste lu par les lecteurs d'écran. */}
      <h1 className="sr-only text-xl font-semibold tracking-tight text-navy sm:text-2xl md:not-sr-only">
        {title}
      </h1>
      {description && <p className="text-sm text-muted md:mt-1">{description}</p>}
    </div>
  );
}

/**
 * Parent : enfant affiché (paramètre `?enfant=`, sinon le premier). Les rubriques sans droit sur le lien affichent
 * un message au lieu d'appeler l'API (qui répondrait 404).
 */
export function useChild(): PortalChildDto | null {
  const { me } = usePortal();
  const params = useSearchParams();
  const id = params.get('enfant');
  return me.children.find((c) => c.id === id) ?? me.children[0] ?? null;
}

export function ChildPicker() {
  const { me } = usePortal();
  const child = useChild();
  const pathname = usePathname();
  if (me.children.length < 2 || !child) return null;
  return (
    <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="Enfant">
      {me.children.map((c) => (
        <Link
          key={c.id}
          href={`${pathname}?enfant=${c.id}`}
          role="tab"
          aria-selected={c.id === child.id}
          className={cn(
            'whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition-colors',
            c.id === child.id
              ? 'bg-primary text-white ring-primary'
              : 'bg-white text-navy ring-line hover:bg-primary-light',
          )}
        >
          {c.firstName} {c.lastName}
        </Link>
      ))}
    </div>
  );
}

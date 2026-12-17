'use client';

import {
  Building2,
  Check,
  CircleHelp,
  ChevronDown,
  Globe,
  LogOut,
  Menu as MenuIcon,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMe } from '@/components/providers/me-provider';
import { Menu, MenuItem } from '@/components/ui/menu';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { helpSectionFor, visibleHelp } from '@/lib/help';
import { useMediaQuery } from '@/lib/use-media-query';
import { AcademicYearSelect } from './academic-year-select';
import { CampusSelect } from './campus-select';
import { GlobalSearch } from './global-search';
import { NotificationBell } from './notification-bell';

function initials(first: string, last: string): string {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const help = helpSectionFor(pathname, visibleHelp(me.permissions));
  const toast = useToast();
  const [switching, setSwitching] = useState(false);
  const institution = me.activeInstitution;
  // Téléphone et tablette : campus et année passent sur une ligne à part, la barre ne dépasse jamais l'écran.
  const wide = useMediaQuery('(min-width: 1024px)');

  async function switchInstitution(id: string) {
    if (id === institution?.id) return;
    setSwitching(true);
    const result = await apiFetch('/auth/institution', { body: { institutionId: id } });
    setSwitching(false);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' });
    router.replace('/connexion');
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-1 border-b border-line bg-white/90 px-2 backdrop-blur sm:gap-3 sm:px-4 lg:h-16 lg:px-8">
        {/* Liseré aux couleurs de la charte (principale → accent). */}
        <span
          className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-primary to-accent"
          aria-hidden
        />
        <button
          type="button"
          className="shrink-0 rounded-lg p-2 text-muted hover:bg-surface lg:hidden"
          onClick={onOpenMobile}
          aria-label="Ouvrir le menu"
        >
          <MenuIcon className="size-5" />
        </button>

        {institution ? (
          me.institutions.length > 1 ? (
            <Menu
              label="Changer d’établissement"
              align="left"
              trigger={(open) => (
                <span className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm font-medium text-navy hover:bg-surface">
                  <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
                  <span className="max-w-48 truncate">{institution.name}</span>
                  <ChevronDown
                    className={`size-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
                    aria-hidden
                  />
                </span>
              )}
            >
              {(close) => (
                <>
                  <p className="px-2.5 pb-1.5 pt-1 text-xs font-medium text-muted">
                    Établissements
                  </p>
                  {me.institutions.map((i) => (
                    <MenuItem
                      key={i.id}
                      active={i.id === institution.id}
                      icon={
                        i.id === institution.id ? (
                          <Check className="size-4" />
                        ) : (
                          <span className="size-4" />
                        )
                      }
                      onClick={() => {
                        close();
                        void switchInstitution(i.id);
                      }}
                    >
                      {i.name}
                    </MenuItem>
                  ))}
                </>
              )}
            </Menu>
          ) : (
            <span className="flex min-w-0 items-center gap-2 px-1 text-sm font-medium text-navy">
              <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="max-w-56 truncate">{institution.name}</span>
            </span>
          )
        ) : (
          me.user.isPlatformAdmin && (
            <span className="min-w-0 truncate text-sm font-medium text-navy">
              Administration de la plateforme
            </span>
          )
        )}

        {institution?.access === 'exceptional' && (
          <span className="hidden shrink-0 rounded-full bg-warning/15 px-2.5 py-1 text-xs font-medium text-navy lg:inline">
            Accès exceptionnel — lecture seule
          </span>
        )}
        {switching && <span className="text-xs text-muted">Changement…</span>}

        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-2 xl:gap-3">
          {institution && <GlobalSearch />}
          {institution && wide && <CampusSelect key={institution.id} />}
          {institution && wide && <AcademicYearSelect />}
          {institution && <NotificationBell />}
          {institution && (
            <Link
              href={help ? `/aide#${help.id}` : '/aide'}
              title={help ? `Aide : ${help.title}` : 'Aide'}
              aria-label={help ? `Aide : ${help.title}` : 'Aide'}
              className="hidden rounded-lg p-2 text-muted hover:bg-surface hover:text-primary sm:block"
            >
              <CircleHelp className="size-5" aria-hidden />
            </Link>
          )}
          <a
            href="/accueil"
            target="_blank"
            rel="noopener"
            title="Ouvrir le site public dans un nouvel onglet"
            className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-primary hover:bg-primary-light 2xl:flex"
          >
            <Globe className="size-4" aria-hidden />
            Voir le site
          </a>
          <div className="hidden h-6 w-px bg-line sm:block" aria-hidden />
          <Menu
            label="Menu du profil"
            trigger={() => (
              <span className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 hover:bg-surface">
                <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
                  {initials(me.user.firstName, me.user.lastName)}
                </span>
                <span className="hidden text-left 2xl:block">
                  <span className="block text-sm font-medium leading-tight text-navy">
                    {me.user.firstName} {me.user.lastName}
                  </span>
                  <span className="block text-xs leading-tight text-muted">{me.user.email}</span>
                </span>
                <ChevronDown className="hidden size-4 text-muted sm:block" aria-hidden />
              </span>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={<UserCircle className="size-4 text-muted" />}
                  onClick={() => {
                    close();
                    router.push('/mon-compte');
                  }}
                >
                  Mon compte
                </MenuItem>
                <MenuItem
                  icon={<ShieldCheck className="size-4 text-muted" />}
                  onClick={() => {
                    close();
                    router.push('/mon-compte#securite');
                  }}
                >
                  Sécurité et mot de passe
                </MenuItem>
                <div className="my-1 h-px bg-line" />
                <MenuItem
                  danger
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
      {institution && !wide && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2 empty:hidden sm:px-4">
          {institution.access === 'exceptional' && (
            <span className="w-full rounded-full bg-warning/15 px-2.5 py-1 text-center text-xs font-medium text-navy">
              Accès exceptionnel — lecture seule
            </span>
          )}
          <CampusSelect key={institution.id} />
          <AcademicYearSelect />
        </div>
      )}
    </>
  );
}

'use client';
/* eslint-disable @next/next/no-img-element -- logo du site servi tel quel depuis public */
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MENU, SITE } from '../content/site';

/**
 * En-tête collant : logo, menu à sous-menus (survol et clavier), bouton « Candidater ». Il s'affine au défilement ;
 * sur mobile, menu plein écran en accordéon.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-40 border-b bg-white/95 backdrop-blur transition-shadow ${
        scrolled ? 'border-transparent shadow-[0_6px_24px_rgba(30,11,61,0.08)]' : 'border-[#EEE9F6]'
      }`}
    >
      <div
        className={`mx-auto flex max-w-[1240px] items-center justify-between gap-6 px-5 transition-[height] ${
          scrolled ? 'h-[68px]' : 'h-[84px]'
        }`}
      >
        <Link href="/accueil" aria-label="IUP-Santé, accueil" className="shrink-0">
          <img
            src={SITE.logo}
            alt="IUP-Santé — Institut Universitaire Professionnel en Santé"
            className={`w-auto transition-[height] ${scrolled ? 'h-[48px]' : 'h-[58px]'}`}
          />
        </Link>

        <nav className="hidden items-center lg:flex" aria-label="Menu principal">
          {MENU.map((item) => (
            <div key={item.label} className="group relative">
              <Link
                href={item.href}
                className={`flex items-center gap-1 rounded-full px-4 py-2 font-[family-name:var(--font-poppins)] text-[15px] font-medium transition ${
                  active(item.href)
                    ? 'text-[#670CD7]'
                    : 'text-[#1E0B3D] hover:bg-[#F4EEFD] hover:text-[#670CD7]'
                }`}
              >
                {item.label}
                {item.children && (
                  <ChevronDown className="size-4 stroke-[1.75] transition group-hover:rotate-180" />
                )}
              </Link>
              {item.children && (
                <div className="invisible absolute top-full left-1/2 z-50 w-max min-w-[280px] -translate-x-1/2 pt-3 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  <div className="rounded-2xl border border-[#EEE9F6] bg-white p-2 shadow-[0_18px_40px_rgba(30,11,61,0.14)]">
                    {item.children.map((child, i) => {
                      const group = child.group && child.group !== item.children![i - 1]?.group;
                      return (
                        <div key={child.href + child.label}>
                          {group && (
                            <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-[2px] text-[#0A9A00] uppercase">
                              {child.group}
                            </p>
                          )}
                          <Link
                            href={child.href}
                            className="block max-w-[380px] rounded-lg px-3 py-2 text-[14px] text-[#3B3552] transition hover:bg-[#F4EEFD] hover:text-[#670CD7]"
                          >
                            {child.label}
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/admission"
            className="hidden items-center gap-2 rounded-full bg-[#670CD7] px-5 py-2.5 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(103,12,215,0.28)] transition hover:bg-[#5208B0] sm:inline-flex"
          >
            Candidater <ArrowRight className="size-4" />
          </Link>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-full text-[#1E0B3D] hover:bg-[#F4EEFD] lg:hidden"
            aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          className="absolute inset-x-0 top-full h-[calc(100dvh-60px)] overflow-y-auto border-t border-[#EEE9F6] bg-white px-5 pt-2 pb-10 lg:hidden"
          aria-label="Menu mobile"
        >
          {MENU.map((item) => {
            const expanded = section === item.label;
            return (
              <div key={item.label} className="border-b border-[#EEE9F6]">
                <div className="flex items-center justify-between">
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="flex-1 py-4 font-[family-name:var(--font-poppins)] text-[17px] font-medium text-[#1E0B3D]"
                  >
                    {item.label}
                  </Link>
                  {item.children && (
                    <button
                      type="button"
                      className="grid size-11 place-items-center text-[#670CD7]"
                      aria-label={`${expanded ? 'Replier' : 'Déplier'} ${item.label}`}
                      aria-expanded={expanded}
                      onClick={() => setSection(expanded ? null : item.label)}
                    >
                      <ChevronDown
                        className={`size-5 transition ${expanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  )}
                </div>
                {expanded && (
                  <div className="pb-3">
                    {item.children?.map((child) => (
                      <Link
                        key={child.href + child.label}
                        href={child.href}
                        onClick={() => setOpen(false)}
                        className="block rounded-lg px-3 py-2.5 text-[15px] text-[#4B4563] active:bg-[#F4EEFD]"
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div className="mt-6 grid gap-3">
            <Link
              href="/admission"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-2 rounded-full bg-[#670CD7] px-5 py-3.5 text-[15px] font-semibold text-white"
            >
              Candidater <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/bibliotheque-numerique"
              onClick={() => setOpen(false)}
              className="rounded-full border border-[#E2D6F7] px-5 py-3.5 text-center text-[15px] font-medium text-[#1E0B3D]"
            >
              Bibliothèque numérique
            </Link>
            <Link
              href="/connexion"
              onClick={() => setOpen(false)}
              className="rounded-full border border-[#E2D6F7] px-5 py-3.5 text-center text-[15px] font-medium text-[#1E0B3D]"
            >
              Espace EDUCORE (connexion)
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

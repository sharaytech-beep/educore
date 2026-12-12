'use client';
/* eslint-disable @next/next/no-img-element -- logo du site servi tel quel depuis public */
import { ArrowUpRight, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MENU, SITE } from '../content/site';

/**
 * En-tête institutionnel : ligne de services fine (bibliothèque, EDUCORE), logo, navigation en petites capitales à
 * panneaux déroulants, « Candidater ». Sur mobile : menu plein écran, rubriques dépliables.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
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
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-40 bg-white">
      <div
        className={`border-b border-[#E6E2DA] transition-shadow ${scrolled ? 'shadow-[0_1px_0_#E6E2DA,0_10px_30px_rgba(22,17,43,0.06)]' : ''}`}
      >
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-8 px-6">
          <Link href="/accueil" aria-label="IUP-Santé, accueil" className="shrink-0 py-4">
            <img
              src={SITE.logo}
              alt="IUP-Santé — Institut Universitaire Professionnel en Santé"
              className={`w-auto transition-[height] duration-300 ${scrolled ? 'h-[44px]' : 'h-[54px]'}`}
            />
          </Link>

          <nav className="hidden h-full items-stretch xl:flex" aria-label="Menu principal">
            {MENU.map((item) => (
              <div key={item.label} className="group">
                <Link
                  href={item.href}
                  className={`relative flex h-full items-center px-4 py-8 text-[12.5px] font-semibold tracking-[0.14em] uppercase transition-colors ${
                    active(item.href) ? 'text-[#670CD7]' : 'text-[#16112B] hover:text-[#670CD7]'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute inset-x-4 bottom-0 h-[2px] origin-left bg-[#670CD7] transition-transform duration-300 ${
                      active(item.href) ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                    }`}
                  />
                </Link>
                {item.children && (
                  <div className="invisible absolute inset-x-0 top-full z-50 border-y border-[#E6E2DA] bg-white opacity-0 transition duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                    <div className="mx-auto grid max-w-[1320px] grid-cols-[280px_1fr] gap-12 px-6 py-10">
                      <div>
                        <p className="font-[family-name:var(--font-serif)] text-[30px] leading-tight font-light text-[#16112B]">
                          {item.label}
                        </p>
                        <Link
                          href={item.href}
                          className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#670CD7] hover:underline"
                        >
                          Vue d’ensemble <ArrowUpRight className="size-4" />
                        </Link>
                      </div>
                      <ul className="columns-2 gap-12">
                        {item.children.map((child, i) => {
                          const group = child.group && child.group !== item.children![i - 1]?.group;
                          return (
                            <li key={child.href + child.label} className="break-inside-avoid">
                              {group && (
                                <p className="pt-2 pb-2 text-[11px] font-semibold tracking-[0.18em] text-[#8A8698] uppercase">
                                  {child.group}
                                </p>
                              )}
                              <Link
                                href={child.href}
                                className="block border-b border-[#EFECE6] py-2.5 text-[15px] text-[#16112B] transition hover:pl-1 hover:text-[#670CD7]"
                              >
                                {child.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </nav>

          <div className="flex items-center gap-5">
            <Link
              href="/bibliotheque-numerique"
              className="hidden text-[13px] text-[#4A4660] hover:text-[#670CD7] 2xl:inline"
            >
              Bibliothèque
            </Link>
            <Link
              href="/connexion"
              className="hidden text-[13px] text-[#4A4660] hover:text-[#670CD7] lg:inline"
            >
              Espace EDUCORE
            </Link>
            <Link
              href="/admission"
              className="hidden items-center gap-2 bg-[#16112B] px-5 py-3 text-[13px] font-semibold tracking-[0.08em] text-white uppercase transition hover:bg-[#670CD7] sm:inline-flex"
            >
              Candidater <ArrowUpRight className="size-4" />
            </Link>
            <button
              type="button"
              className="-mr-2 grid size-11 place-items-center text-[#16112B] xl:hidden"
              aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="size-6" /> : <Menu className="size-6" />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <nav
          className="absolute inset-x-0 top-full h-[calc(100dvh-70px)] overflow-y-auto bg-white px-6 pt-4 pb-12 xl:hidden"
          aria-label="Menu mobile"
        >
          {MENU.map((item) => {
            const expanded = section === item.label;
            return (
              <div key={item.label} className="border-b border-[#E6E2DA]">
                <button
                  type="button"
                  className="flex w-full items-center justify-between py-5 text-left font-[family-name:var(--font-serif)] text-[26px] font-light text-[#16112B]"
                  aria-expanded={expanded}
                  onClick={() => setSection(expanded ? null : item.label)}
                >
                  {item.label}
                  <span className="text-[22px] text-[#670CD7]">{expanded ? '–' : '+'}</span>
                </button>
                {expanded && (
                  <div className="pb-5">
                    <Link
                      href={item.href}
                      className="block py-2 text-[15px] font-medium text-[#670CD7]"
                    >
                      Vue d’ensemble
                    </Link>
                    {item.children?.map((child) => (
                      <Link
                        key={child.href + child.label}
                        href={child.href}
                        className="block py-2 text-[15px] text-[#4A4660]"
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div className="mt-8 grid gap-3 text-[15px]">
            <Link
              href="/admission"
              className="flex items-center justify-center gap-2 bg-[#16112B] px-5 py-4 font-semibold tracking-[0.08em] text-white uppercase"
            >
              Candidater <ArrowUpRight className="size-4" />
            </Link>
            <Link href="/bibliotheque-numerique" className="py-2 text-[#4A4660]">
              Bibliothèque numérique
            </Link>
            <Link href="/connexion" className="py-2 text-[#4A4660]">
              Espace EDUCORE
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

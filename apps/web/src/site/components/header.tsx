'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import {
  ArrowRight,
  Baby,
  BookOpen,
  BriefcaseMedical,
  Building2,
  ChevronDown,
  FlaskConical,
  GraduationCap,
  Landmark,
  MapPin,
  Menu,
  MessageSquareQuote,
  Microscope,
  Newspaper,
  RefreshCcw,
  Search,
  Stethoscope,
  Target,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type CSSProperties } from 'react';
import { MENU, SITE, type MenuItem } from '../content/site';
import { LangSwitch, useT } from '../i18n/client';
import type { Dict } from '../i18n/dict';

/** Libellé traduit d'une rubrique ou d'un lien du menu (les noms de diplômes restent tels quels). */
const topLabel = (t: Dict, item: MenuItem) =>
  ((t.menu as Record<string, unknown>)[item.href] as string | undefined) ?? item.label;
const childLabel = (t: Dict, label: string) => t.menu.children[label] ?? label;

/**
 * En-tête collant : logo, menu à méga-menus (survol ou clavier : liens de la rubrique avec icônes),
 * bouton « Demande d'admission » ; menu repliable sur mobile.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  // Au défilement, l'en-tête se resserre et passe en verre dépoli.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={`sticky top-0 z-40 transition-[background-color,box-shadow] duration-300 ${
        scrolled
          ? 'bg-white/85 shadow-[0_10px_30px_rgba(35,1,78,0.10)] backdrop-blur-xl backdrop-saturate-150'
          : 'bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]'
      }`}
    >
      <div
        className={`mx-auto flex max-w-[1200px] items-center justify-between px-4 transition-[height] duration-300 ${
          scrolled ? 'h-[66px]' : 'h-[80px]'
        }`}
      >
        <Link href="/accueil" aria-label="IUP-Santé, accueil">
          <img
            src={SITE.logo}
            alt="IUP-Santé"
            className={`w-auto transition-[height] duration-300 ${scrolled ? 'h-[54px]' : 'h-[70px]'}`}
          />
        </Link>

        <nav className="hidden items-center lg:flex" aria-label={t.menu.main}>
          <Link
            href="/accueil"
            className={`group/nav relative px-3 font-[family-name:var(--font-poppins)] text-[14.5px] font-medium transition-[padding] duration-300 ${
              scrolled ? 'py-6' : 'py-8'
            } ${
              pathname === '/accueil' || pathname === '/'
                ? 'text-[#561C96]'
                : 'text-[#2A0B52] hover:text-[#561C96]'
            }`}
          >
            {t.menu.home}
            <Underline on={pathname === '/accueil' || pathname === '/'} scrolled={scrolled} />
          </Link>
          {MENU.map((item) => (
            <div key={item.label} className="group">
              <Link
                href={item.href}
                className={`group/nav relative flex items-center gap-1 px-3 font-[family-name:var(--font-poppins)] text-[14.5px] font-medium transition-[padding] duration-300 ${
                  scrolled ? 'py-6' : 'py-8'
                } ${active(item.href) ? 'text-[#561C96]' : 'text-[#2A0B52] hover:text-[#561C96]'}`}
              >
                {topLabel(t, item)}
                {item.children && (
                  <ChevronDown className="size-4 stroke-[1.75] transition group-hover:rotate-180" />
                )}
                <Underline on={active(item.href)} scrolled={scrolled} />
              </Link>
              {item.children && <MegaPanel item={item} t={t} />}
            </div>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <button
            type="button"
            onClick={() => setSearching((v) => !v)}
            aria-expanded={searching}
            aria-controls="site-search"
            aria-label={t.formations.searchButton}
            className="grid size-11 place-items-center rounded-full text-[#2A0B52] transition hover:bg-[#F4EEFD] hover:text-[#561C96]"
          >
            {searching ? <X className="size-5" /> : <Search className="size-5" />}
          </button>
          <Link
            href="/admission"
            className="site-sheen hidden items-center gap-2 rounded-full bg-gradient-to-r from-[#22A33A] to-[#1B8A30] px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white shadow-[0_8px_22px_rgba(34,163,58,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(86,28,150,0.35)] hover:from-[#561C96] hover:to-[#3B0F73] lg:inline-flex"
          >
            <GraduationCap className="size-5" /> {t.menu.admission}
          </Link>
        </div>

        <button
          type="button"
          className="p-2 text-[#561C96] lg:hidden"
          aria-label={open ? t.menu.close : t.menu.open}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-7" /> : <Menu className="size-7" />}
        </button>
      </div>

      {/* Recherche : envoie vers le catalogue des formations, filtré par le texte saisi */}
      {searching && (
        <form
          id="site-search"
          role="search"
          action="/formations"
          className="site-rise absolute inset-x-0 top-full hidden border-t border-[#F1EBFA] bg-white shadow-[0_18px_30px_rgba(35,1,78,0.08)] lg:block"
        >
          <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-4">
            <Search className="size-5 text-[#18862F]" aria-hidden />
            <label htmlFor="site-search-q" className="sr-only">
              {t.formations.search}
            </label>
            <input
              id="site-search-q"
              name="q"
              autoFocus
              placeholder={t.formations.search}
              className="h-12 flex-1 bg-transparent font-[family-name:var(--font-poppins)] text-[16px] text-[#24202A] outline-none placeholder:text-[#94A3B8]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full bg-[#561C96] px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white transition hover:bg-[#670CD7]"
            >
              {t.formations.searchButton} <ArrowRight className="size-4" />
            </button>
          </div>
        </form>
      )}

      {open && (
        <nav
          className="max-h-[75vh] overflow-y-auto border-t border-[#eee] bg-white px-4 pb-6 lg:hidden"
          aria-label="Menu mobile"
        >
          {MENU.map((item) => (
            <div key={item.label} className="border-b border-[#eee] py-2">
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className="block py-2 font-[family-name:var(--font-poppins)] text-[16px] font-medium text-black"
              >
                {topLabel(t, item)}
              </Link>
              {item.children?.map((child) => (
                <Link
                  key={child.href + child.label}
                  href={child.href}
                  onClick={() => setOpen(false)}
                  className="block py-1.5 pl-4 text-[14px] text-[#54595F]"
                >
                  {childLabel(t, child.label)}
                </Link>
              ))}
            </div>
          ))}
          <Link
            href="/admission"
            onClick={() => setOpen(false)}
            className="mt-4 inline-block bg-[#22A33A] px-4 py-3 text-[14px] font-semibold text-white"
          >
            {t.menu.admissionRequest}
          </Link>
          <div className="mt-4 flex flex-wrap items-center gap-5 text-[14px] text-[#561C96]">
            <LangSwitch />
            <Link href="/bibliotheque-numerique" onClick={() => setOpen(false)}>
              {t.top.library}
            </Link>
            <Link href="/connexion" onClick={() => setOpen(false)} className="font-semibold">
              EDUCORE
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

/** Trait vert sous un lien du menu : présent sur la rubrique active, qui s'étire au survol pour les autres. */
function Underline({ on, scrolled }: { on: boolean; scrolled: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute inset-x-3 h-[3px] origin-center rounded-full bg-gradient-to-r from-[#22A33A] to-[#7BEA72] transition-[transform,bottom] duration-300 ${
        scrolled ? 'bottom-4' : 'bottom-6'
      } ${on ? 'scale-x-100' : 'scale-x-0 group-hover/nav:scale-x-100'}`}
    />
  );
}

/** Icône d'un lien du méga-menu, d'après son adresse ou son libellé. */
function iconFor(href: string, label: string): LucideIcon {
  const k = `${href} ${label}`.toLowerCase();
  if (/qui-sommes/.test(k)) return Building2;
  if (/mission|valeurs/.test(k)) return Target;
  if (/gouvernance/.test(k)) return Landmark;
  if (/directeur/.test(k)) return MessageSquareQuote;
  if (/sage-femme|lsio-s/.test(k)) return Baby;
  if (/infirmier|lsio-i|aide|soignant/.test(k)) return Stethoscope;
  if (/biologie|lbm/.test(k)) return Microscope;
  if (/master/.test(k)) return GraduationCap;
  if (/delegue|délégué/.test(k)) return BriefcaseMedical;
  if (/continues/.test(k)) return RefreshCcw;
  if (/politique-de-recherche/.test(k)) return FlaskConical;
  if (/publication/.test(k)) return BookOpen;
  if (/vie-etudiante|vie étudiante/.test(k)) return UsersRound;
  if (/campus|sites/.test(k)) return MapPin;
  if (/actualit/.test(k)) return Newspaper;
  return ArrowRight;
}

/** Méga-menu d'une rubrique : liens par groupe, chacun avec son icône, et appel à candidater. */
function MegaPanel({ item, t }: { item: MenuItem; t: Dict }) {
  const children = item.children ?? [];
  const groups = [...new Set(children.map((c) => c.group ?? ''))];
  return (
    <div className="invisible absolute inset-x-0 top-full z-50 origin-top -translate-y-2 border-t-[3px] border-[#22A33A] bg-white opacity-0 shadow-[0_24px_50px_rgba(35,1,78,0.18)] transition duration-300 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[1fr_300px] gap-10 px-4 py-8">
        <div>
          <Link
            href={item.href}
            className="inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[20px] font-bold text-[#561C96] hover:text-[#22A33A]"
          >
            {topLabel(t, item)} <ArrowRight className="size-5" />
          </Link>
          <div
            className={`mt-5 grid gap-x-8 gap-y-6 ${groups.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}
          >
            {groups.map((g) => (
              <div key={g || 'liens'}>
                {g && (
                  <p className="mb-3 text-[12px] font-bold tracking-[2px] text-[#22A33A] uppercase">
                    {t.menu.groups[g] ?? g}
                  </p>
                )}
                <ul className={groups.length === 1 ? 'grid grid-cols-2 gap-3' : 'grid gap-2'}>
                  {children
                    .filter((c) => (c.group ?? '') === g)
                    .map((c, i) => {
                      const Icon = iconFor(c.href, c.label);
                      return (
                        <li
                          key={c.href + c.label}
                          className="site-mega-item"
                          style={{ '--rise-delay': `${60 + i * 45}ms` } as CSSProperties}
                        >
                          <Link
                            href={c.href}
                            className="group/link flex items-center gap-3 rounded-xl p-2 transition hover:bg-[#F7F2FE]"
                          >
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F1E8FD] text-[#561C96] transition group-hover/link:bg-[#561C96] group-hover/link:text-white">
                              <Icon className="size-5" />
                            </span>
                            <span className="font-[family-name:var(--font-poppins)] text-[13.5px] leading-snug text-[#2A0B52] group-hover/link:text-[#561C96]">
                              {childLabel(t, c.label)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="relative isolate flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#561C96] to-[#2A0B52] p-6 text-white">
          <span
            className="site-blob absolute -right-16 -bottom-16 -z-10 size-48 rounded-full bg-[#22A33A]/45"
            aria-hidden
          />
          <div>
            <GraduationCap className="size-9 text-[#7BEA72]" />
            <p className="mt-4 font-[family-name:var(--font-poppins)] text-[20px] leading-snug font-bold">
              {t.menu.ctaTitle}
            </p>
            <p className="mt-2 text-[14px] text-white/80">{t.menu.ctaText}</p>
          </div>
          <Link
            href="/admission"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#22A33A] px-4 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white hover:bg-white hover:text-[#561C96]"
          >
            {t.menu.admissionRequest} <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

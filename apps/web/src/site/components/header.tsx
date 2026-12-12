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
  Stethoscope,
  Target,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { MENU, SITE, type MenuItem } from '../content/site';

/**
 * En-tête collant : logo, menu à méga-menus (survol ou clavier : liens de la rubrique avec icônes),
 * bouton « Demande d'admission » ; menu repliable sur mobile.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
      <div className="mx-auto flex h-[80px] max-w-[1200px] items-center justify-between px-4">
        <Link href="/accueil" aria-label="IUP-Santé, accueil">
          <img src={SITE.logo} alt="IUP-Santé" className="h-[70px] w-auto" />
        </Link>

        <nav className="hidden items-center lg:flex" aria-label="Menu principal">
          <Link
            href="/accueil"
            className={`relative px-3 py-8 font-[family-name:var(--font-poppins)] text-[14.5px] font-medium ${
              pathname === '/accueil' || pathname === '/'
                ? 'text-[#561C96]'
                : 'text-[#2A0B52] hover:text-[#561C96]'
            }`}
          >
            Accueil
            {(pathname === '/accueil' || pathname === '/') && (
              <span className="absolute inset-x-3 bottom-6 h-[3px] rounded-full bg-[#22A33A]" />
            )}
          </Link>
          {MENU.map((item) => (
            <div key={item.label} className="group">
              <Link
                href={item.href}
                className={`relative flex items-center gap-1 px-3 py-8 font-[family-name:var(--font-poppins)] text-[14.5px] font-medium ${
                  active(item.href) ? 'text-[#561C96]' : 'text-[#2A0B52] hover:text-[#561C96]'
                }`}
              >
                {item.label}
                {item.children && (
                  <ChevronDown className="size-4 stroke-[1.75] transition group-hover:rotate-180" />
                )}
                {active(item.href) && (
                  <span className="absolute inset-x-3 bottom-6 h-[3px] rounded-full bg-[#22A33A]" />
                )}
              </Link>
              {item.children && <MegaPanel item={item} />}
            </div>
          ))}
        </nav>

        <Link
          href="/admission"
          className="hidden items-center gap-2 rounded-lg bg-[#22A33A] px-5 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(34,163,58,0.3)] transition hover:bg-[#561C96] lg:inline-flex"
        >
          <GraduationCap className="size-5" /> Admission
        </Link>

        <button
          type="button"
          className="p-2 text-[#561C96] lg:hidden"
          aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-7" /> : <Menu className="size-7" />}
        </button>
      </div>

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
                {item.label}
              </Link>
              {item.children?.map((child) => (
                <Link
                  key={child.href + child.label}
                  href={child.href}
                  onClick={() => setOpen(false)}
                  className="block py-1.5 pl-4 text-[14px] text-[#54595F]"
                >
                  {child.label}
                </Link>
              ))}
            </div>
          ))}
          <Link
            href="/admission"
            onClick={() => setOpen(false)}
            className="mt-4 inline-block bg-[#22A33A] px-4 py-3 text-[14px] font-semibold text-white"
          >
            Demande d&apos;admission
          </Link>
          <div className="mt-4 flex gap-5 text-[14px] text-[#561C96]">
            <Link href="/bibliotheque-numerique" onClick={() => setOpen(false)}>
              Bibliothèque numérique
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
function MegaPanel({ item }: { item: MenuItem }) {
  const children = item.children ?? [];
  const groups = [...new Set(children.map((c) => c.group ?? ''))];
  return (
    <div className="invisible absolute inset-x-0 top-full z-50 border-t-[3px] border-[#22A33A] bg-white opacity-0 shadow-[0_18px_40px_rgba(35,1,78,0.14)] transition duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
      <div className="mx-auto grid max-w-[1200px] grid-cols-[1fr_300px] gap-10 px-4 py-8">
        <div>
          <Link
            href={item.href}
            className="inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[20px] font-bold text-[#561C96] hover:text-[#22A33A]"
          >
            {item.label} <ArrowRight className="size-5" />
          </Link>
          <div
            className={`mt-5 grid gap-x-8 gap-y-6 ${groups.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}
          >
            {groups.map((g) => (
              <div key={g || 'liens'}>
                {g && (
                  <p className="mb-3 text-[12px] font-bold tracking-[2px] text-[#22A33A] uppercase">
                    {g}
                  </p>
                )}
                <ul className={groups.length === 1 ? 'grid grid-cols-2 gap-3' : 'grid gap-2'}>
                  {children
                    .filter((c) => (c.group ?? '') === g)
                    .map((c) => {
                      const Icon = iconFor(c.href, c.label);
                      return (
                        <li key={c.href + c.label}>
                          <Link
                            href={c.href}
                            className="group/link flex items-center gap-3 rounded-xl p-2 transition hover:bg-[#F7F2FE]"
                          >
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#F1E8FD] text-[#561C96] transition group-hover/link:bg-[#561C96] group-hover/link:text-white">
                              <Icon className="size-5" />
                            </span>
                            <span className="font-[family-name:var(--font-poppins)] text-[13.5px] leading-snug text-[#2A0B52] group-hover/link:text-[#561C96]">
                              {c.label}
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
        <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#561C96] to-[#2A0B52] p-6 text-white">
          <div>
            <GraduationCap className="size-9 text-[#7BEA72]" />
            <p className="mt-4 font-[family-name:var(--font-poppins)] text-[20px] leading-snug font-bold">
              Venez vite travailler pour la santé !
            </p>
            <p className="mt-2 text-[14px] text-white/80">
              Déposez votre demande d’admission en ligne.
            </p>
          </div>
          <Link
            href="/admission"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#22A33A] px-4 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white hover:bg-white hover:text-[#561C96]"
          >
            Demande d’admission <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

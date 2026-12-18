'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowUpRight, ChevronDown, Menu, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { MENU, SITE, type MenuItem } from '../content/site';
import { useTr } from '../i18n/client';
import { Social } from './icons';

/**
 * En-tête collant comme sur iupsante.sn : logo, menu à méga-menus (survol ou clavier), bouton « Demande
 * d'admission », puis « Bonjour Prénom Nom » si le visiteur est connecté ; menu repliable sur mobile.
 */
export function SiteHeader({ visitor = null }: { visitor?: string | null }) {
  const pathname = usePathname();
  const T = useTr();
  const [open, setOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="relative z-40 bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
      <div className="mx-auto flex h-[64px] max-w-[1140px] items-center justify-between px-4 lg:h-[86px]">
        <Link href="/accueil" aria-label={T('IUP-Santé, accueil')}>
          <img src={SITE.logo} alt="IUP-Santé" className="h-[50px] w-auto lg:h-[70px]" />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label={T('Menu principal')}>
          {MENU.map((item) => (
            <div key={item.label} className="group">
              <Link
                href={item.href}
                className={`flex items-center gap-1.5 px-4 py-8 font-[family-name:var(--font-poppins)] text-[16px] font-medium ${
                  active(item.href) ? 'text-[#7a7a7a]' : 'text-black group-hover:text-[#7a7a7a]'
                }`}
              >
                {T(item.label)}
                {item.children && <ChevronDown className="size-4 stroke-[1.5]" />}
              </Link>
              {item.children && <MegaPanel item={item} />}
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-3 xl:gap-4">
          <Link
            href="/admission"
            className="hidden items-center gap-2 rounded-full bg-[#0ABA00] px-5 py-[11px] font-[family-name:var(--font-poppins)] text-[14px] font-semibold whitespace-nowrap text-white transition hover:bg-[#670CD7] lg:inline-flex"
          >
            {T('Demande d’admission')}
            <ArrowUpRight className="hidden size-4 stroke-[2.5] xl:block" aria-hidden />
          </Link>

          {visitor && <ConnectedBadge name={visitor} />}

          <button
            type="button"
            className="p-2 text-[#670CD7] lg:hidden"
            aria-label={open ? T('Fermer le menu') : T('Ouvrir le menu')}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-7" /> : <Menu className="size-7" />}
          </button>
        </div>
      </div>

      {open && (
        <nav
          className="max-h-[calc(100dvh-140px)] overflow-y-auto border-t border-[#eee] bg-white px-4 pb-6 lg:hidden"
          aria-label={T('Menu mobile')}
        >
          {MENU.map((item) => (
            <MobileSection
              key={item.label}
              item={item}
              active={active(item.href)}
              onNavigate={() => setOpen(false)}
            />
          ))}
          <Link
            href="/admission"
            onClick={() => setOpen(false)}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0ABA00] px-5 py-3 text-[14px] font-semibold text-white"
          >
            {T('Demande d’admission')}
            <ArrowUpRight className="size-4 stroke-[2.5]" aria-hidden />
          </Link>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-[#670CD7]">
            <Link href="/bibliotheque-numerique" onClick={() => setOpen(false)}>
              {T('Bibliothèque numérique')}
            </Link>
            <Link href="/application" onClick={() => setOpen(false)}>
              {T('Application mobile')}
            </Link>
            <Link
              href="/connexion"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 font-semibold"
            >
              <img
                src="/icons/icon.svg"
                alt=""
                aria-hidden
                width={18}
                height={18}
                className="size-[18px] rounded-[5px]"
              />
              {visitor ? T('Mon espace EDUCORE') : 'EDUCORE'}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

/**
 * Rubrique du menu mobile (Institut, Formations…) : repliée par défaut, elle se déplie d'un toucher ; les
 * formations restent rangées par groupe. Fond gris clair au survol, comme le reste de l'interface.
 */
function MobileSection({
  item,
  active,
  onNavigate,
}: {
  item: MenuItem;
  active: boolean;
  onNavigate: () => void;
}) {
  const T = useTr();
  const [expanded, setExpanded] = useState(active);
  const children = item.children ?? [];
  const groups = [...new Set(children.map((c) => c.group ?? ''))];
  const rowCls = 'rounded-lg transition-colors hover:bg-[#F3F5F9] focus-visible:bg-[#F3F5F9]';
  const childLink = (c: (typeof children)[number]) => (
    <Link
      key={c.href + c.label}
      href={c.href}
      onClick={onNavigate}
      className={`block px-3 py-2 text-[14px] text-[#54595F] hover:text-[#670CD7] ${rowCls}`}
    >
      {T(c.label)}
    </Link>
  );

  return (
    <div className="border-b border-[#eee] py-1">
      <div className="flex items-center">
        <Link
          href={item.href}
          onClick={onNavigate}
          className={`flex-1 px-3 py-3 font-[family-name:var(--font-poppins)] text-[16px] font-medium ${
            active ? 'text-[#670CD7]' : 'text-black'
          } ${rowCls}`}
        >
          {T(item.label)}
        </Link>
        {children.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${expanded ? T('Replier') : T('Déplier')} ${T(item.label)}`}
            onClick={() => setExpanded((v) => !v)}
            className={`grid size-11 place-items-center text-[#670CD7] ${rowCls}`}
          >
            <ChevronDown
              className={`size-5 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>
      {expanded && children.length > 0 && (
        <div className="mb-2 ml-3 border-l-2 border-[#F4EEFD] pl-2">
          {groups.length > 1
            ? groups.map((g) => (
                <div key={g} className="pt-1">
                  <p className="px-3 pt-2 pb-1 text-[12px] font-semibold tracking-wide text-[#670CD7] uppercase">
                    {T(g)}
                  </p>
                  {children.filter((c) => (c.group ?? '') === g).map(childLink)}
                </div>
              ))
            : children.map(childLink)}
        </div>
      )}
    </div>
  );
}

/**
 * « Bonjour Prénom Nom » d'un visiteur connecté, avec un point vert ; mène à son espace (la connexion redirige).
 * Entre 1024 et 1280 px, le menu occupe toute la largeur : seule l'icône reste, le nom est dans l'infobulle.
 */
function ConnectedBadge({ name }: { name: string }) {
  const T = useTr();
  return (
    <Link
      href="/connexion"
      title={`${T('Bonjour')} ${name} — ${T('Connecté : ouvrir mon espace EDUCORE')}`}
      aria-label={`${T('Bonjour')} ${name}`}
      className="group/badge flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[#23014E]"
    >
      <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-[#F4EEFD] text-[#670CD7]">
        <UserRound className="size-5" aria-hidden />
        <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-white bg-[#0ABA00]" />
      </span>
      <span className="block leading-tight lg:hidden xl:block">
        <span className="block text-[12px] text-[#54595F]">{T('Bonjour')}</span>
        <span className="block max-w-[90px] truncate text-[14px] font-semibold group-hover/badge:underline sm:max-w-[130px]">
          {name}
        </span>
      </span>
    </Link>
  );
}

/**
 * Méga-menu d'une rubrique, comme sur iupsante.sn : voile violet sur toute la largeur ; à gauche le titre, la
 * présentation de la rubrique et les réseaux sociaux ; à droite les liens (groupes dépliables pour les formations).
 */
function MegaPanel({ item }: { item: MenuItem }) {
  const children = item.children ?? [];
  const groups = [...new Set(children.map((c) => c.group ?? ''))];
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const T = useTr();
  // Survol comme sur iupsante.sn : vert translucide pour les liens du menu, violet pour les sous-liens ; texte blanc.
  const linkBase =
    'block px-3 py-[15px] font-[family-name:var(--font-roboto)] text-[15px] leading-[1.2] whitespace-nowrap text-white transition';
  const linkCls = `${linkBase} hover:bg-[#0ABA00]/40 focus-visible:bg-[#0ABA00]/40`;
  const subLinkCls = `${linkBase} hover:bg-[#670CD7]/80 focus-visible:bg-[#670CD7]/80`;
  return (
    <div className="invisible absolute inset-x-0 top-full z-50 opacity-0 transition duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
      <div className="min-h-dvh bg-[#2B0763]/70">
        <div className="mx-auto max-w-[1140px] px-4 pt-14 pb-20">
          <div className="grid grid-cols-[minmax(0,564px)_minmax(0,1fr)] gap-11 border-t border-[#0ABA00] pt-8">
            <div>
              <Link
                href={item.href}
                className="font-[family-name:var(--font-roboto)] text-[32px] font-semibold text-white hover:text-[#0ABA00]"
              >
                {T(item.label)}
              </Link>
              {item.description && (
                <p className="mt-5 text-justify font-[family-name:var(--font-roboto)] text-[18px] leading-[1.5] text-white">
                  {T(item.description)}
                </p>
              )}
              <div className="mt-8 border-t border-[#0ABA00]" />
              <div className="mt-6 flex gap-2">
                {SITE.social.map((s) => (
                  <a
                    key={s.icon}
                    href={s.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={s.label}
                    className="grid size-9 place-items-center rounded-full bg-[#670CD7] text-white transition hover:bg-[#0ABA00]"
                  >
                    <Social icon={s.icon} className="size-4" />
                  </a>
                ))}
              </div>
            </div>
            <div>
              {groups.length > 1
                ? groups.map((g) => (
                    <div key={g}>
                      <button
                        type="button"
                        aria-expanded={openGroup === g}
                        onClick={() => setOpenGroup((o) => (o === g ? null : g))}
                        className="flex w-full items-center gap-2 px-3 py-4 font-[family-name:var(--font-roboto)] text-[16px] text-white transition hover:bg-[#0ABA00]/40 focus-visible:bg-[#0ABA00]/40"
                      >
                        <ChevronDown
                          className={`size-4 stroke-[2.5] transition ${openGroup === g ? 'rotate-180' : ''}`}
                        />
                        {T(g)}
                      </button>
                      {openGroup === g && (
                        <div className="pb-2 pl-4">
                          {children
                            .filter((c) => c.group === g)
                            .map((c) => (
                              <Link key={c.href + c.label} href={c.href} className={subLinkCls}>
                                {T(c.label)}
                              </Link>
                            ))}
                        </div>
                      )}
                    </div>
                  ))
                : children.map((c) => (
                    <Link key={c.href + c.label} href={c.href} className={linkCls}>
                      {T(c.label)}
                    </Link>
                  ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

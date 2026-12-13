'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MEGA_PHOTOS, MENU, SITE, type MenuItem } from '../content/site';

/**
 * En-tête collant : logo, menu à méga-menus (survol ou clavier : liens de la rubrique et photos qui défilent),
 * bouton « Demande d'admission » ; menu repliable sur mobile.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
      <div className="mx-auto flex h-[86px] max-w-[1140px] items-center justify-between px-4">
        <Link href="/accueil" aria-label="IUP-Santé, accueil">
          <img src={SITE.logo} alt="IUP-Santé" className="h-[70px] w-auto" />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Menu principal">
          {MENU.map((item) => (
            <div key={item.label} className="group">
              <Link
                href={item.href}
                className={`flex items-center gap-1.5 px-4 py-8 font-[family-name:var(--font-poppins)] text-[16px] font-medium ${
                  active(item.href) ? 'text-[#7a7a7a]' : 'text-black hover:text-[#670CD7]'
                }`}
              >
                {item.label}
                {item.children && <ChevronDown className="size-4 stroke-[1.5]" />}
              </Link>
              {item.children && <MegaPanel item={item} />}
            </div>
          ))}
        </nav>

        <Link
          href="/admission"
          className="hidden bg-[#0ABA00] px-[13px] py-[11px] font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white transition hover:bg-[#670CD7] lg:inline-block"
        >
          Demande d&apos;admission
        </Link>

        <button
          type="button"
          className="p-2 text-[#670CD7] lg:hidden"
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
            className="mt-4 inline-block bg-[#0ABA00] px-4 py-3 text-[14px] font-semibold text-white"
          >
            Demande d&apos;admission
          </Link>
          <div className="mt-4 flex gap-5 text-[14px] text-[#670CD7]">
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

/** Méga-menu d'une rubrique : présentation, liens (par groupe) et photos qui défilent à droite. */
function MegaPanel({ item }: { item: MenuItem }) {
  const photos = MEGA_PHOTOS[item.label] ?? [];
  const children = item.children ?? [];
  const groups = [...new Set(children.map((c) => c.group ?? ''))];
  return (
    <div className="invisible absolute inset-x-0 top-full z-50 border-t-2 border-[#0ABA00] bg-white opacity-0 shadow-[0_18px_40px_rgba(0,0,0,0.12)] transition duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
      <div className="mx-auto grid max-w-[1140px] grid-cols-[1fr_360px] gap-10 px-4 py-8">
        <div>
          <Link
            href={item.href}
            className="inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[22px] font-semibold text-[#670CD7] hover:text-[#0ABA00]"
          >
            {item.label} <ArrowRight className="size-5" />
          </Link>
          <div
            className={`mt-5 grid gap-x-10 gap-y-6 ${groups.length > 1 ? 'grid-cols-3' : 'grid-cols-2'}`}
          >
            {groups.map((g) => (
              <div
                key={g || 'liens'}
                className={groups.length === 1 ? 'col-span-2 columns-2 gap-10' : ''}
              >
                {g && (
                  <p className="mb-2 text-[12px] font-bold tracking-[2px] text-[#0ABA00] uppercase">
                    {g}
                  </p>
                )}
                {children
                  .filter((c) => (c.group ?? '') === g)
                  .map((c) => (
                    <Link
                      key={c.href + c.label}
                      href={c.href}
                      className="block break-inside-avoid border-b border-[#F0EAFB] py-2.5 font-[family-name:var(--font-poppins)] text-[14px] text-[#333] transition hover:pl-1 hover:text-[#670CD7]"
                    >
                      {c.label}
                    </Link>
                  ))}
              </div>
            ))}
          </div>
        </div>
        {photos.length > 0 && <MegaSlider photos={photos} />}
      </div>
    </div>
  );
}

/** Photos du méga-menu : fondu enchaîné toutes les 3,5 s, points de navigation. */
function MegaSlider({ photos }: { photos: Array<{ src: string; caption: string }> }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (photos.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % photos.length), 3500);
    return () => clearInterval(timer);
  }, [photos.length]);
  return (
    <div className="relative h-[240px] overflow-hidden rounded-[10px] bg-[#F4EEFD]">
      {photos.map((p, i) => (
        <img
          key={p.src}
          src={p.src}
          alt={p.caption}
          loading="lazy"
          className={`absolute inset-0 size-full object-cover transition-opacity duration-700 ${
            i === index ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-[#23014E]/80 to-transparent px-4 pt-10 pb-3">
        <p className="font-[family-name:var(--font-poppins)] text-[14px] font-medium text-white">
          {photos[index]?.caption}
        </p>
        <div className="flex gap-1.5">
          {photos.map((p, i) => (
            <button
              key={p.src}
              type="button"
              aria-label={`Photo ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? 'w-5 bg-[#0ABA00]' : 'w-1.5 bg-white/70'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

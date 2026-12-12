'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ChevronDown, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { MENU, SITE } from '../content/site';

/** En-tête collant : logo, menu à sous-menus (survol), bouton « Demande d'admission » ; menu repliable sur mobile. */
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
            <div key={item.label} className="group relative">
              <Link
                href={item.href}
                className={`flex items-center gap-1.5 px-4 py-8 font-[family-name:var(--font-poppins)] text-[16px] font-medium ${
                  active(item.href) ? 'text-[#7a7a7a]' : 'text-black hover:text-[#670CD7]'
                }`}
              >
                {item.label}
                {item.children && <ChevronDown className="size-4 stroke-[1.5]" />}
              </Link>
              {item.children && (
                <div className="invisible absolute top-full left-0 z-50 min-w-[260px] translate-y-2 border-t-2 border-[#0ABA00] bg-white py-3 opacity-0 shadow-[0_10px_30px_rgba(0,0,0,0.12)] transition group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                  {item.children.map((child, i) => {
                    const group = child.group && child.group !== item.children![i - 1]?.group;
                    return (
                      <div key={child.href + child.label}>
                        {group && (
                          <p className="px-5 pt-3 pb-1 text-[12px] font-bold tracking-[2px] text-[#670CD7] uppercase">
                            {child.group}
                          </p>
                        )}
                        <Link
                          href={child.href}
                          className="block px-5 py-2 font-[family-name:var(--font-poppins)] text-[14px] text-[#333] hover:bg-[#F4EEFD] hover:text-[#670CD7]"
                        >
                          {child.label}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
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
        </nav>
      )}
    </header>
  );
}

'use client';

import { ArrowRight, ChevronDown, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/auth/auth-card';

type Item = { href: string; label: string; text?: string };

function Dropdown({ label, items }: { label: string; items: readonly Item[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-[15px] text-navy/80 transition-colors hover:text-primary"
      >
        {label}
        <ChevronDown
          className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      <div
        className={`absolute left-1/2 top-full z-50 w-80 -translate-x-1/2 pt-2 transition-all duration-150 ${
          open ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'
        }`}
      >
        <ul className="rounded-2xl border border-line bg-white p-2 shadow-xl shadow-navy/10">
          {items.map((it) => (
            <li key={it.label}>
              <a
                href={it.href}
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-2.5 hover:bg-primary-light"
              >
                <span className="block font-bold text-navy">{it.label}</span>
                {it.text && <span className="block text-sm text-muted">{it.text}</span>}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function SiteHeader({
  features,
  audiences,
  demoHref,
}: {
  features: readonly Item[];
  audiences: readonly Item[];
  demoHref?: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobile ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobile]);

  const simple = [
    { href: '#securite', label: 'Sécurité' },
    ...(demoHref ? [{ href: '#contact', label: 'Contact' }] : []),
  ];

  return (
    <header
      className={`sticky top-0 z-40 transition-all ${
        scrolled || mobile
          ? 'border-b border-line/80 bg-white/90 shadow-sm shadow-navy/5 backdrop-blur-xl'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <nav
        aria-label="Navigation principale"
        className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8"
      >
        <a href="#accueil" aria-label="EDUCORE, retour en haut de la page">
          <Logo />
        </a>

        <div className="hidden items-center gap-1 lg:flex">
          <a
            href="#accueil"
            className="rounded-lg px-3 py-2 text-[15px] text-navy/80 hover:text-primary"
          >
            Accueil
          </a>
          <Dropdown label="Fonctionnalités" items={features} />
          <Dropdown label="Pour qui ?" items={audiences} />
          {simple.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-2 text-[15px] text-navy/80 hover:text-primary"
            >
              {l.label}
            </a>
          ))}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/connexion"
            className="rounded-xl px-4 py-2.5 text-[15px] font-bold text-navy hover:text-primary"
          >
            Se connecter
          </Link>
          {demoHref && (
            <a
              href={demoHref}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-bold text-white shadow-lg shadow-primary/25 transition hover:-translate-y-px hover:bg-[#5A0BBE]"
            >
              Demander une démonstration
            </a>
          )}
        </div>

        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-xl text-navy ring-1 ring-line lg:hidden"
          aria-expanded={mobile}
          aria-controls="menu-mobile"
          aria-label={mobile ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setMobile((m) => !m)}
        >
          {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>

      {mobile && (
        <div
          id="menu-mobile"
          className="h-[calc(100dvh-72px)] overflow-y-auto border-t border-line bg-white px-5 pb-10 pt-4 lg:hidden"
        >
          <a
            href="#accueil"
            onClick={() => setMobile(false)}
            className="block rounded-xl px-3 py-3 font-bold text-navy"
          >
            Accueil
          </a>
          {[
            { title: 'Fonctionnalités', items: features },
            { title: 'Pour qui ?', items: audiences },
          ].map((g) => (
            <div key={g.title} className="mt-3">
              <p className="px-3 text-xs font-bold uppercase tracking-[0.16em] text-muted">
                {g.title}
              </p>
              <ul className="mt-1">
                {g.items.map((it) => (
                  <li key={it.label}>
                    <a
                      href={it.href}
                      onClick={() => setMobile(false)}
                      className="block rounded-xl px-3 py-2.5 text-navy hover:bg-primary-light"
                    >
                      {it.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {simple.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setMobile(false)}
              className="mt-1 block rounded-xl px-3 py-3 font-bold text-navy"
            >
              {l.label}
            </a>
          ))}
          <div className="mt-6 grid gap-3">
            {demoHref && (
              <a
                href={demoHref}
                className="inline-flex h-12 items-center justify-center rounded-xl bg-primary font-bold text-white"
              >
                Demander une démonstration
              </a>
            )}
            <Link
              href="/connexion"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl font-bold text-navy ring-1 ring-line"
            >
              Se connecter
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

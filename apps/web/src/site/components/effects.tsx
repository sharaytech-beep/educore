'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Apparition au défilement des éléments `data-reveal` du site (une seule fois chacun). Rien n'est masqué sans ce
 * script ni quand le visiteur demande moins d'animations : la classe `site-reveal` n'est posée qu'ici.
 */
export function RevealObserver() {
  const pathname = usePathname();
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;
    const root = document.documentElement;
    root.classList.add('site-reveal');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    const scan = () => {
      // Les sections des pages (hors en-tête) apparaissent aussi, sans avoir à les marquer une à une.
      document
        .querySelectorAll('main > section:not(:first-child), main > div > section')
        .forEach((el) => {
          if (!el.hasAttribute('data-reveal') && !el.querySelector('[data-reveal]')) {
            el.setAttribute('data-reveal', '');
          }
        });
      document.querySelectorAll('[data-reveal]:not(.is-visible)').forEach((el) => io.observe(el));
    };
    scan();
    // Contenu ajouté après coup (listes filtrées, chargements) : observé aussi.
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);
  return null;
}

/**
 * Chiffre qui défile jusqu'à sa valeur quand il apparaît (« 1 500+ », « 95% »). Le texte reste la valeur exacte
 * pour les lecteurs d'écran et sans animation.
 */
export function CountUp({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const match = /^(\D*)([\d\s.,]+)(.*)$/.exec(value);
  const target = match ? Number(match[2]!.replace(/[\s.,]/g, '')) : NaN;
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || !match || !Number.isFinite(target) || target === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const fmt = (n: number) => `${match[1]}${n.toLocaleString('fr-FR')}${match[3]}`;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const step = (t: number) => {
          const k = Math.min(1, (t - start) / 1600);
          const eased = 1 - Math.pow(1 - k, 3);
          setShown(fmt(Math.round(target * eased)));
          if (k < 1) raf = requestAnimationFrame(step);
          else setShown(value);
        };
        setShown(fmt(0));
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la valeur publiée ne change pas
  }, [value]);
  return (
    <span ref={ref} className={className}>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}

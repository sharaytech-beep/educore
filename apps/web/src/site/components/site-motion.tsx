'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Mouvement du site public :
 * - apparition des blocs au défilement (textes qui montent, cartes en cascade, colonnes par les côtés,
 *   images dévoilées en rideau avec un zoom qui se pose) ; aucun balisage à poser dans les pages ;
 * - barre de chargement violet → vert pendant le passage d'une page à l'autre.
 * Rien ne bouge si le visiteur a demandé moins d'animations (prefers-reduced-motion).
 */

/** Zones animées : le contenu des pages, la newsletter et le pied de page (pas l'en-tête ni les boutons flottants). */
const ROOTS = '.iup-site > main, .iup-site > section, .iup-site > footer';
/** Candidats, pris dans l'ordre du document : un bloc déjà animé emporte son contenu. */
const CANDIDATES =
  '.grid > *, h1, h2, h3, h4, p, ul, ol, dl, blockquote, table, form, figure, img, iframe, video, .site-light, a, button';
/** Déjà animé autrement (diaporama, entrées d'en-tête) ou décoratif. */
const SKIP =
  '[data-no-reveal], .site-rise, .site-marquee, [aria-hidden="true"], [role="dialog"], [aria-roledescription]';
const MEDIA = '.site-light, img, figure, iframe, video';
/** Temps laissé à l'animation avant de rendre l'élément à ses propres transitions (survols). */
const SETTLE_MS = 1700;

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Choisit l'effet d'un élément, ou null s'il ne doit pas être animé. */
function effectFor(el: HTMLElement, firstScan: boolean): string | null {
  if (el.closest(SKIP)) return null;
  const parentTagged = el.parentElement?.closest('[data-reveal]');
  if (parentTagged) return null;
  const cs = getComputedStyle(el);
  if (cs.position === 'absolute' || cs.position === 'fixed' || cs.position === 'sticky')
    return null;
  if (cs.display === 'inline' || cs.display === 'contents' || cs.display === 'none') return null;
  if (el.matches('a, button') && el.closest('p, li, h1, h2, h3, h4, nav')) return null;

  const box = el.getBoundingClientRect();
  if (box.height < 4 || box.width < 4) return null;
  const isGridChild = el.parentElement
    ? getComputedStyle(el.parentElement).display === 'grid'
    : false;
  // Une colonne plus haute que l'écran n'est pas animée d'un bloc : son contenu le sera.
  if (isGridChild && box.height > window.innerHeight * 1.3) return null;

  // Ce que le visiteur voit déjà reste en place (l'entrée de la page s'en charge) : pas de clignement.
  const inView = box.top < window.innerHeight && box.bottom > 0;
  const aboveFold = box.top + window.scrollY < window.innerHeight * 0.92;
  if (inView || (firstScan && aboveFold)) return null;

  // Une image seule se pose en fondu ; un bloc d'image (carte, cadre) se dévoile en rideau.
  if (el.matches('img, iframe, video')) return 'zoom';
  if (el.matches(MEDIA) || el.firstElementChild?.matches(MEDIA)) return 'unveil';
  if (isGridChild && el.parentElement) {
    const cells = Array.from(el.parentElement.children) as HTMLElement[];
    if (cells.length === 2) {
      const [a, b] = cells.map((c) => c.getBoundingClientRect());
      // Deux colonnes côte à côte : chacune arrive de son côté.
      if (a && b && Math.abs(a.top - b.top) < 40) return cells[0] === el ? 'left' : 'right';
    }
  }
  return 'up';
}

function useScrollReveal(pathname: string) {
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const timers = new Set<number>();
    /** Fait entrer une série de blocs, en cascade, puis les rend à leurs propres transitions. */
    const reveal = (els: HTMLElement[]) => {
      els
        .sort((x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
        .forEach((el, i) => {
          const delay = Math.min(i, 6) * 95;
          el.style.setProperty('--reveal-delay', `${delay}ms`);
          el.setAttribute('data-revealed', '');
          observer.unobserve(el);
          const t = window.setTimeout(() => {
            timers.delete(t);
            el.setAttribute('data-reveal', 'done');
            el.style.removeProperty('--reveal-delay');
          }, delay + SETTLE_MS);
          timers.add(t);
        });
    };
    const observer = new IntersectionObserver(
      (entries) =>
        reveal(entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement)),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    /**
     * Rattrapage au défilement : un bloc sauté (ancre, page rechargée plus bas) s'affiche sans animation ;
     * en bas de page, ce qui est à l'écran entre (la marge basse de l'observateur ne l'atteindrait jamais).
     */
    const catchUp = () => {
      const atEnd =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const entering: HTMLElement[] = [];
      document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])').forEach((el) => {
        const box = el.getBoundingClientRect();
        if (box.bottom < 0) {
          observer.unobserve(el);
          el.setAttribute('data-revealed', '');
          el.setAttribute('data-reveal', 'done');
        } else if (atEnd && box.top < window.innerHeight) entering.push(el);
      });
      if (entering.length) reveal(entering);
    };
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        catchUp();
      });
    };

    const scan = (firstScan: boolean) => {
      document.querySelectorAll<HTMLElement>(ROOTS).forEach((root) => {
        root.querySelectorAll<HTMLElement>(CANDIDATES).forEach((el) => {
          if (el.hasAttribute('data-reveal')) return;
          const effect = effectFor(el, firstScan);
          if (!effect) return;
          el.setAttribute('data-reveal', effect);
          if (effect === 'unveil') {
            el.querySelectorAll('img').forEach((m) => m.setAttribute('data-reveal-media', ''));
          }
        });
        // Tout bloc encore caché est suivi, y compris ceux balisés avant un nouveau montage.
        root
          .querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])')
          .forEach((el) => observer.observe(el));
      });
    };
    scan(true);
    window.addEventListener('scroll', onScroll, { passive: true });

    // Contenu arrivé plus tard (listes chargées, onglets) : animé s'il est encore sous l'écran.
    let timer = 0;
    const mo = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => scan(false), 120);
    });
    document
      .querySelectorAll(ROOTS)
      .forEach((root) => mo.observe(root, { childList: true, subtree: true }));
    return () => {
      mo.disconnect();
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      // Un bloc en cours d'animation est rendu tout de suite à son état final.
      timers.forEach((t) => window.clearTimeout(t));
      document
        .querySelectorAll<HTMLElement>('[data-reveal][data-revealed]:not([data-reveal="done"])')
        .forEach((el) => {
          el.setAttribute('data-reveal', 'done');
          el.style.removeProperty('--reveal-delay');
        });
    };
  }, [pathname]);
}

type NavState = 'idle' | 'loading' | 'done';

/** Barre fine en haut de l'écran entre le clic sur un lien et l'affichage de la page suivante. */
function useNavProgress(pathname: string) {
  const [state, setState] = useState<NavState>('idle');
  const current = useRef(pathname);

  useEffect(() => {
    const start = () => setState('loading');
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = e.target instanceof Element ? e.target.closest('a') : null;
      if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      start();
    };
    document.addEventListener('click', click);
    window.addEventListener('popstate', start);
    return () => {
      document.removeEventListener('click', click);
      window.removeEventListener('popstate', start);
    };
  }, []);

  useEffect(() => {
    if (current.current === pathname) return;
    current.current = pathname;
    setState((s) => (s === 'loading' ? 'done' : s));
  }, [pathname]);

  useEffect(() => {
    if (state === 'idle') return;
    const t = window.setTimeout(() => setState('idle'), state === 'done' ? 650 : 12000);
    return () => window.clearTimeout(t);
  }, [state]);

  return state;
}

export function SiteMotion() {
  const pathname = usePathname();
  useScrollReveal(pathname);
  const nav = useNavProgress(pathname);
  if (nav === 'idle') return null;
  return (
    <div className="site-nav-progress" data-state={nav} aria-hidden>
      <span />
    </div>
  );
}

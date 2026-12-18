'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Mouvement du site public :
 * - apparition des blocs au défilement avec parallaxe (« Parallax fade appear ») : textes qui montent, cartes en
 *   cascade, colonnes par les côtés, images dévoilées en rideau, puis chaque bloc flotte à sa vitesse ;
 * - boutons remplis de gauche à droite au survol (« Fill Left to Right ») ;
 * - aucun balisage à poser dans les pages ;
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

/** Vrai si un parent coupe ce qui dépasse : un bloc qui flotterait y serait rogné (ex. bande du slogan). */
function insideClip(el: HTMLElement) {
  for (let p = el.parentElement; p && !p.matches(ROOTS); p = p.parentElement) {
    if (getComputedStyle(p).overflowY !== 'visible') return true;
  }
  return false;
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
    /**
     * Parallaxe : chaque bloc flotte selon sa distance au centre de l'écran, les images plus que les textes.
     * Toutes les mesures d'abord, puis toutes les écritures (pas de recalcul de mise en page à chaque bloc).
     */
    const parallax = () => {
      const vh = window.innerHeight;
      const range = window.innerWidth < 768 ? 16 : 30;
      const moves: Array<[HTMLElement, number]> = [];
      document.querySelectorAll<HTMLElement>('[data-depth]').forEach((el) => {
        const box = el.getBoundingClientRect();
        if (box.bottom < -200 || box.top > vh + 200) return;
        const offset = (box.top + box.height / 2 - vh / 2) * Number(el.dataset.depth);
        moves.push([el, Math.max(-range, Math.min(range, offset))]);
      });
      moves.forEach(([el, y]) => el.style.setProperty('--py', `${y.toFixed(1)}px`));
    };
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        catchUp();
        parallax();
      });
    };

    const scan = (firstScan: boolean) => {
      document.querySelectorAll<HTMLElement>(ROOTS).forEach((root) => {
        root.querySelectorAll<HTMLElement>(CANDIDATES).forEach((el) => {
          if (el.hasAttribute('data-reveal')) return;
          const effect = effectFor(el, firstScan);
          if (!effect) return;
          el.setAttribute('data-reveal', effect);
          if (effect !== 'zoom' && !insideClip(el)) {
            el.dataset.depth = effect === 'unveil' ? '0.07' : '0.04';
          }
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
    parallax();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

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
      window.removeEventListener('resize', onScroll);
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

/** Couleur de remplissage d'un bouton selon son fond : le vert se remplit de violet, le reste de vert ou de violet. */
function fillOf(el: HTMLElement): { base: string; fill: string } | null {
  const cs = getComputedStyle(el);
  if (cs.position === 'fixed' || cs.display === 'none') return null;
  const [r = 0, g = 0, b = 0, a = 1] = (cs.backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
  if (!cs.backgroundColor.startsWith('rgb') || a < 0.6) return null;
  const box = el.getBoundingClientRect();
  if (box.width < 64 || box.height < 26 || box.height > 72 || !el.textContent?.trim()) return null;
  const green = g > r + 40 && g > b + 40;
  const violet = b > g + 60 && r > g;
  return { base: cs.backgroundColor, fill: green ? '#670CD7' : violet ? '#0ABA00' : '#670CD7' };
}

/** Boutons du site (« Fill Left to Right ») : repérés à leur fond plein, sans balisage dans les pages. */
function useButtonFill(pathname: string) {
  useEffect(() => {
    const site = document.querySelector('.iup-site');
    if (!site) return;
    const check = (el: HTMLElement) => {
      if (el.hasAttribute('data-fill-checked') || el.closest('[data-no-fill]')) return;
      const colours = fillOf(el);
      // Bouton encore masqué (menu fermé) : on le regardera quand il sera visible.
      if (!colours && el.getBoundingClientRect().width === 0) return;
      el.setAttribute('data-fill-checked', '');
      if (!colours) return;
      el.style.setProperty('--fill-base', colours.base);
      el.style.setProperty('--fill', colours.fill);
      el.setAttribute('data-fill', '');
    };
    const scan = () => site.querySelectorAll<HTMLElement>('a, button').forEach(check);
    scan();
    let timer = 0;
    const mo = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(scan, 150);
    });
    mo.observe(site, { childList: true, subtree: true });
    // Filet : un bouton apparu sans changement du document (menu ouvert) est repéré au premier passage de la souris.
    const over = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('a, button') : null;
      if (el && site.contains(el)) check(el);
    };
    site.addEventListener('pointerover', over as EventListener);
    return () => {
      mo.disconnect();
      window.clearTimeout(timer);
      site.removeEventListener('pointerover', over as EventListener);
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
  useButtonFill(pathname);
  const nav = useNavProgress(pathname);
  if (nav === 'idle') return null;
  return (
    <div className="site-nav-progress" data-state={nav} aria-hidden>
      <span />
    </div>
  );
}

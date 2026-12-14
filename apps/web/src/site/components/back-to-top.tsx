'use client';
import { ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTr } from '../i18n/client';

/**
 * Bouton vert « remonter en haut » (coin bas droit, comme sur iupsante.sn), visible après un peu de défilement.
 * Sa place reste réservée quand il est masqué, pour que l'assistant à côté ne bouge pas.
 */
export function BackToTop() {
  const T = useTr();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button
      type="button"
      aria-label={T('Revenir en haut de la page')}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={`grid size-[50px] place-items-center rounded-full bg-[#0ABA00] text-white shadow-lg transition hover:bg-[#670CD7] ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <ChevronUp className="size-7 stroke-[2.5]" />
    </button>
  );
}

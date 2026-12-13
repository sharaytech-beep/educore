'use client';
import { ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useT } from '../i18n/client';

/** Bouton vert « remonter en haut » (à gauche : à droite, WhatsApp et l'assistant), visible après un peu de défilement. */
export function BackToTop() {
  const { t } = useT();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!visible) return null;
  return (
    <button
      type="button"
      aria-label={t.footer.backToTop}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-5 left-5 z-40 grid size-[50px] place-items-center rounded-full bg-[#22A33A] text-white shadow-lg transition hover:bg-[#561C96]"
    >
      <ChevronUp className="size-7 stroke-[2.5]" />
    </button>
  );
}

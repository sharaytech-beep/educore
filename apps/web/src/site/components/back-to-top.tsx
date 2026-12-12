'use client';
import { ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';

/** Bouton vert « remonter en haut », visible après un peu de défilement. */
export function BackToTop() {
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
      aria-label="Revenir en haut de la page"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed right-5 bottom-5 z-40 grid size-[50px] place-items-center rounded-full bg-[#22A33A] text-white shadow-lg transition hover:bg-[#561C96]"
    >
      <ChevronUp className="size-7 stroke-[2.5]" />
    </button>
  );
}

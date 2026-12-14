'use client';
import { ChevronLeft, ChevronRight, Megaphone } from 'lucide-react';
import Link from 'next/link';
import type { PublicSiteAnnouncementDto } from '@educore/validation';
import { useEffect, useState } from 'react';
import { useApi } from '@/lib/use-api';
import { SITE } from '../content/site';
import { useT, useTr } from '../i18n/client';

/**
 * Annonces de la barre du haut, gérées dans EDUCORE (Communication › Bandeau du site, D-92) et lues en direct :
 * une à la fois, glissement vertical toutes les 4 s (pause au survol), flèches pour passer à la main. Mouvement
 * réduit respecté. Sans annonce affichée aujourd'hui, la place reste vide.
 */
export function AnnouncementTicker() {
  const { data } = useApi<PublicSiteAnnouncementDto[]>(
    `/public/site/${SITE.institutionSlug}/announcements`,
  );
  const { lang } = useT();
  const T = useTr();
  // En anglais : la version écrite dans EDUCORE, sinon le catalogue du site, sinon le texte français.
  const announcements = (data ?? []).map((a) => ({
    ...a,
    text: lang === 'en' ? (a.textEn ?? T(a.text)) : a.text,
  }));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = announcements.length;
  useEffect(() => {
    if (paused || count < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), 4000);
    return () => clearInterval(timer);
  }, [paused, count]);
  const go = (step: number) => setIndex((i) => (i + step + count) % count);
  if (count === 0) return null;

  return (
    <div
      className="mx-auto flex max-w-[1140px] items-center gap-2 border-t border-white/15 px-4 py-1.5 text-[14px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Megaphone className="size-4 shrink-0 text-[#22A33A]" aria-hidden />
      <div className="relative h-6 min-w-0 flex-1 overflow-hidden" aria-live="polite">
        {announcements.map((a, i) => {
          const position =
            i === index
              ? 'translate-y-0 opacity-100'
              : i === (index - 1 + count) % count
                ? '-translate-y-full opacity-0'
                : 'translate-y-full opacity-0';
          const cls = `absolute inset-0 truncate leading-[1.6] font-semibold transition-all duration-500 motion-reduce:transition-none ${position}`;
          const hidden = i !== index;
          return a.href ? (
            <Link
              key={`${i}-${a.text}`}
              href={a.href}
              className={`${cls} hover:underline`}
              aria-hidden={hidden}
              tabIndex={hidden ? -1 : 0}
            >
              {a.text}
            </Link>
          ) : (
            <span key={`${i}-${a.text}`} className={cls} aria-hidden={hidden}>
              {a.text}
            </span>
          );
        })}
      </div>
      {count > 1 && (
        <div className="hidden shrink-0 items-center sm:flex">
          <button
            type="button"
            aria-label={T('Annonce précédente')}
            onClick={() => go(-1)}
            className="grid size-6 place-items-center rounded hover:bg-white/15"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-label={T('Annonce suivante')}
            onClick={() => go(1)}
            className="grid size-6 place-items-center rounded hover:bg-white/15"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

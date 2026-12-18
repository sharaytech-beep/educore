'use client';
/* eslint-disable @next/next/no-img-element -- vignettes servies par YouTube */
import { CalendarDays, Play } from 'lucide-react';
import { useState } from 'react';
import { useT } from '../i18n/client';

export interface GalleryVideo {
  id: string;
  title: string;
  /** Date déjà mise en forme. */
  date: string;
}

const thumb = (id: string, size: 'hq' | 'mq' = 'hq') =>
  `https://i.ytimg.com/vi/${id}/${size}default.jpg`;

/**
 * Lecteur de la chaîne YouTube : vignette d'abord, la vidéo (youtube-nocookie) ne se charge qu'au clic. La liste
 * choisit la vidéo du lecteur : à droite sur l'accueil (`side`), en grille sur la page Vidéos (`grid`).
 */
export function VideoGallery({
  videos,
  layout = 'side',
  tone = 'light',
}: {
  videos: GalleryVideo[];
  layout?: 'side' | 'grid';
  /** Fond de la section : `dark` met en blanc le titre de la vidéo en cours de lecture. */
  tone?: 'light' | 'dark';
}) {
  const { t } = useT();
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const video = videos[current];
  if (!video) return null;
  const others = layout === 'side' ? videos.filter((_, i) => i !== current).slice(0, 3) : videos;

  const choose = (id: string) => {
    setCurrent(videos.findIndex((v) => v.id === id));
    setPlaying(true);
    if (layout === 'grid')
      document.getElementById('lecteur')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const player = (
    <div id="lecteur" className="scroll-mt-40">
      <div className="relative aspect-video overflow-hidden rounded-[22px] bg-[#1E0B3D] shadow-[0_18px_40px_rgba(37,19,45,0.18)]">
        {playing ? (
          <iframe
            key={video.id}
            src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={t.home.play(video.title)}
            className="group absolute inset-0"
          >
            <img src={thumb(video.id)} alt="" className="size-full object-cover" />
            <span className="absolute inset-0 bg-gradient-to-t from-[#1E0B3D]/80 via-[#1E0B3D]/10 to-transparent" />
            <span className="absolute top-1/2 left-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#710B83] shadow-[0_12px_30px_rgba(20,4,45,0.4)] transition duration-300 group-hover:scale-110 group-hover:bg-[#36A900] group-hover:text-white">
              <Play className="ml-1 size-8 fill-current" />
            </span>
            <span className="absolute inset-x-5 bottom-5 text-left">
              <span className="flex items-center gap-1.5 text-[12px] font-extrabold tracking-wide text-[#8BDB4C] uppercase">
                <CalendarDays className="size-3.5" /> {video.date}
              </span>
              <span className="mt-1.5 line-clamp-2 block font-[family-name:var(--font-poppins)] text-[18px] leading-[1.25] font-extrabold text-white md:text-[22px]">
                {video.title}
              </span>
            </span>
          </button>
        )}
      </div>
      {playing && (
        <p
          className={`mt-4 font-[family-name:var(--font-poppins)] text-[18px] leading-[1.25] font-extrabold ${tone === 'dark' ? 'text-white' : 'text-[#4C075D]'}`}
        >
          {video.title}
        </p>
      )}
    </div>
  );

  const item = (v: GalleryVideo, compact: boolean) => {
    const active = v.id === video.id;
    return (
      <li key={v.id}>
        <button
          type="button"
          onClick={() => choose(v.id)}
          aria-label={t.home.play(v.title)}
          aria-current={active || undefined}
          className={`group flex w-full gap-3 rounded-[18px] border bg-white text-left transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(37,19,45,0.11)] ${
            active
              ? 'border-[#710B83] shadow-[0_8px_22px_rgba(113,11,131,0.15)]'
              : 'border-[#EEE9F1]'
          } ${compact ? 'items-center p-2.5' : 'h-full flex-col overflow-hidden'}`}
        >
          <span
            className={`site-light relative block shrink-0 overflow-hidden ${compact ? 'aspect-video w-[136px] rounded-xl' : 'aspect-video w-full'}`}
          >
            <img src={thumb(v.id, 'mq')} alt="" loading="lazy" className="size-full object-cover" />
            <span className="absolute inset-0 grid place-items-center bg-[#1E0B3D]/15">
              <span className="grid size-9 place-items-center rounded-full bg-white/90 text-[#710B83] transition group-hover:bg-[#36A900] group-hover:text-white">
                <Play className="ml-0.5 size-4 fill-current" />
              </span>
            </span>
          </span>
          <span className={`min-w-0 ${compact ? 'pr-2' : 'px-4 pb-4'}`}>
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#36A900] uppercase">
              <CalendarDays className="size-3.5" /> {v.date}
            </span>
            <span
              className={`mt-1 line-clamp-2 block font-[family-name:var(--font-poppins)] leading-[1.25] font-extrabold text-[#4C075D] group-hover:text-[#710B83] ${compact ? 'text-[13.5px]' : 'text-[15px]'}`}
            >
              {v.title}
            </span>
          </span>
        </button>
      </li>
    );
  };

  if (layout === 'side')
    return (
      <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr] lg:items-start">
        {player}
        <ul className="grid gap-3">{others.map((v) => item(v, true))}</ul>
      </div>
    );
  return (
    <div>
      {player}
      <ul className="mt-10 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-4">
        {others.map((v) => item(v, false))}
      </ul>
    </div>
  );
}

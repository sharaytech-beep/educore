import { ArrowRight, Play } from 'lucide-react';
import Link from 'next/link';
import { YOUTUBE_CHANNEL_URL, getChannelVideos } from '../content/youtube';
import { getLang, getT } from '../i18n/server';
import { Eyebrow } from './chrome';
import { articleDate } from './format';
import { VideoGallery } from './video-gallery';

/**
 * Accueil › « Nos vidéos » : les quatre dernières vidéos de la chaîne YouTube (lecteur et liste), sur fond violet nuit,
 * avec un bouton vers la page Vidéos. Rien n'est affiché si le flux de la chaîne est vide ou injoignable.
 */
export async function HomeVideos() {
  const T = await getT();
  const lang = await getLang();
  const videos = (await getChannelVideos()).slice(0, 4).map((v) => ({
    id: v.id,
    title: v.title,
    date: articleDate(v.published.slice(0, 10), lang),
  }));
  if (videos.length === 0) return null;
  return (
    <section className="relative overflow-hidden bg-[linear-gradient(135deg,#1E0B3D_0%,#2B0763_55%,#3D0A8C_100%)] py-16 text-white md:py-20">
      {/* Halos aux couleurs du logo et trame de points, en décor. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-32 -left-24 size-[420px] rounded-full bg-[#670CD7]/45 blur-[110px]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-24 -bottom-32 size-[380px] rounded-full bg-[#0ABA00]/25 blur-[110px]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:22px_22px]"
      />

      <div className="relative mx-auto max-w-[1140px] px-4">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <Eyebrow light>{T('En images')}</Eyebrow>
            <h2 className="mt-4 font-[family-name:var(--font-roboto)] text-[32px] leading-[1.2] font-bold md:text-[40px]">
              {T('Nos vidéos')}
            </h2>
            <span aria-hidden className="mt-4 block h-1 w-20 rounded-full bg-[#0ABA00]" />
            <p className="mt-4 text-[16px] leading-[1.6] text-white/80">
              {T(
                'Cours pratiques, cérémonies et vie du campus : découvrez l’IUP-Santé en vidéo sur sa chaîne YouTube.',
              )}
            </p>
          </div>
          <Link
            href="/videos"
            className="inline-flex items-center gap-2 rounded-full bg-[#0ABA00] px-7 py-3.5 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white shadow-[0_12px_30px_rgba(10,186,0,0.35)] transition hover:bg-[#670CD7]"
          >
            {T('Voir toutes les vidéos')}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="mt-10">
          <VideoGallery videos={videos} layout="side" tone="dark" />
        </div>

        <p className="mt-10 text-center">
          <a
            href={YOUTUBE_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-[15px] font-semibold text-white/85 hover:text-white"
          >
            <span
              className="grid size-7 place-items-center rounded-full bg-[#FF0000] text-white"
              aria-hidden
            >
              <Play className="ml-0.5 size-3.5 fill-current" />
            </span>
            {T('S’abonner à la chaîne YouTube')}
          </a>
        </p>
      </div>
    </section>
  );
}

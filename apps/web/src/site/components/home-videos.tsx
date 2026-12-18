import { ArrowRight, Play } from 'lucide-react';
import Link from 'next/link';
import { YOUTUBE_CHANNEL_URL, getChannelVideos } from '../content/youtube';
import { getLang, getT } from '../i18n/server';
import { Eyebrow } from './chrome';
import { articleDate } from './format';
import { VideoGallery } from './video-gallery';

/**
 * Accueil › « Nos vidéos » : les quatre dernières vidéos de la chaîne YouTube (lecteur et liste),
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
    <section className="relative py-16 md:py-20">
      <div className="relative mx-auto max-w-[1140px] px-4">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <Eyebrow>{T('En images')}</Eyebrow>
            <h2 className="mt-4 font-[family-name:var(--font-roboto)] text-[32px] leading-[1.2] font-bold text-[#670CD7] md:text-[40px]">
              {T('Nos vidéos')}
            </h2>
            <span aria-hidden className="mt-4 block h-1 w-20 rounded-full bg-[#0ABA00]" />
            <p className="mt-4 text-left text-[16px] leading-[1.6] text-[#54595F]">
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
          <VideoGallery videos={videos} layout="side" />
        </div>

        <p className="mt-10 text-center">
          <a
            href={YOUTUBE_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#4C075D] hover:text-[#670CD7]"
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

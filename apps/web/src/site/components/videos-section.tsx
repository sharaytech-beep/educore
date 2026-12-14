import Link from 'next/link';
import { getLang, getT } from '../i18n/server';
import { YOUTUBE_CHANNEL_URL, getChannelVideos } from '../content/youtube';
import { Title } from './chrome';
import { articleDate } from './format';
import { VideoGallery } from './video-gallery';

/**
 * Vidéos de la chaîne YouTube de l'IUP-Santé (flux public relu toutes les heures) : en bas des Actualités
 * (quatre dernières) et sur la page Vidéos (toutes). Rien n'est affiché si le flux est vide ou injoignable.
 */
export async function VideosSection({
  layout,
  limit,
}: {
  layout: 'side' | 'grid';
  limit?: number;
}) {
  const T = await getT();
  const lang = await getLang();
  const all = (await getChannelVideos()).map((v) => ({
    id: v.id,
    title: v.title,
    date: articleDate(v.published.slice(0, 10), lang),
  }));
  if (all.length === 0) return null;
  const videos = limit ? all.slice(0, limit) : all;
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14">
      {limit && (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <Title>{T('Vidéos')}</Title>
          <Link
            href="/videos"
            className="font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-[#670CD7] hover:underline"
          >
            {T('Toutes les vidéos')}
          </Link>
        </div>
      )}
      <VideoGallery videos={videos} layout={layout} />
      <p className="mt-10 text-center">
        <a
          href={YOUTUBE_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-[#670CD7] px-7 py-3 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white transition hover:bg-[#0ABA00]"
        >
          {T('Voir la chaîne YouTube')}
        </a>
      </p>
    </section>
  );
}

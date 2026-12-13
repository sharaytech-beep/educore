import type { Metadata } from 'next';
import { articleDate } from '@/site/components/format';
import { EmptyPage } from '@/site/components/pages';
import { SiteHero } from '@/site/components/site-hero';
import { VideoGallery } from '@/site/components/video-gallery';
import { photo } from '@/site/content/site';
import { YOUTUBE_CHANNEL_URL, getChannelVideos } from '@/site/content/youtube';
import { getDict } from '@/site/i18n/server';

export const metadata: Metadata = {
  title: { absolute: 'Vidéos – IUP-Santé' },
  description: 'Les vidéos de la chaîne YouTube de l’IUP-Santé.',
};

/** Vidéos de la chaîne YouTube de l'institut, lues dans son flux public (mises à jour d'elles-mêmes). */
export default async function Page() {
  const { t } = await getDict();
  const videos = (await getChannelVideos()).map((v) => ({
    id: v.id,
    title: v.title,
    date: articleDate(v.published.slice(0, 10)),
  }));
  return (
    <>
      <SiteHero
        title={t.menu.children['Vidéos'] ?? 'Vidéos'}
        crumbs={[
          { label: t.menu['/actualites'], href: '/actualites' },
          { label: t.menu.children['Vidéos'] ?? 'Vidéos' },
        ]}
        subtitle={t.home.videosLead}
        image={photo('campus-etudiantes')}
        alt=""
      />
      {videos.length > 0 ? (
        <section className="mx-auto max-w-[1200px] px-5 pt-12 pb-16">
          <VideoGallery videos={videos} layout="grid" />
          <p className="mt-10 text-center">
            <a
              href={YOUTUBE_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#710B83] px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-[#710B83] transition hover:bg-[#710B83] hover:text-white"
            >
              {t.home.onYoutube}
            </a>
          </p>
        </section>
      ) : (
        <EmptyPage links={[{ href: '/actualites', label: 'Actualités' }]} />
      )}
    </>
  );
}

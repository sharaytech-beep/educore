import 'server-only';

/** Chaîne YouTube de l'IUP-Santé (@iupsante215). */
export const YOUTUBE_CHANNEL_ID = 'UCIGbheQv-HeLvJm03U4Z28w';
export const YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/@iupsante215';

export interface ChannelVideo {
  id: string;
  title: string;
  /** Date de publication (ISO). */
  published: string;
}

const decode = (t: string) =>
  t
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, '’')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Dernières vidéos de la chaîne, lues dans son flux public (15 au plus, sans clé d'API), relu au plus une fois par
 * heure. En cas d'échec, liste vide : la section vidéo ne s'affiche pas plutôt que de casser la page.
 */
export async function getChannelVideos(): Promise<ChannelVideo[]> {
  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL_ID}`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return [];
    const xml = await res.text();
    const videos: ChannelVideo[] = [];
    for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const id = /<yt:videoId>([\w-]{6,20})<\/yt:videoId>/.exec(entry ?? '')?.[1];
      const title = /<title>([\s\S]*?)<\/title>/.exec(entry ?? '')?.[1];
      const published = /<published>([^<]+)<\/published>/.exec(entry ?? '')?.[1];
      if (id && title && published) videos.push({ id, title: decode(title), published });
    }
    // Les plus récentes d'abord (le flux place parfois une ancienne vidéo épinglée en tête).
    return videos.sort((a, b) => b.published.localeCompare(a.published));
  } catch {
    return [];
  }
}

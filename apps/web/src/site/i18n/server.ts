import { cookies } from 'next/headers';
import { DICTS, LANG_COOKIE, parseLang, type Dict, type Lang } from './dict';

/** Langue choisie par le visiteur (cookie), français par défaut. */
export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get(LANG_COOKIE)?.value);
}

export async function getDict(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: DICTS[lang] };
}

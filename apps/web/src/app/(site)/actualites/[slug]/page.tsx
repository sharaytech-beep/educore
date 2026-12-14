import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageBanner } from '@/site/components/chrome';
import { ArticleContent } from '@/site/components/pages';
import { ARTICLES } from '@/site/content/articles';
import { DEFAULT_BANNER } from '@/site/content/site';
import { getT } from '@/site/i18n/server';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = ARTICLES.find((x) => x.slug === slug);
  const T = await getT();
  return { title: { absolute: a ? `${T(a.title)} – IUP-Santé` : 'IUP-Santé' } };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const a = ARTICLES.find((x) => x.slug === slug);
  if (!a) notFound();
  return (
    <>
      <PageBanner
        title={a.title}
        crumbs={[{ label: 'Actualités', href: '/actualites' }, { label: a.title }]}
        image={DEFAULT_BANNER}
      />
      <ArticleContent a={a} />
    </>
  );
}

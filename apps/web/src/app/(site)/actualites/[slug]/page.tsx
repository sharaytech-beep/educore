import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { articleDate } from '@/site/components/format';
import { ArticleContent } from '@/site/components/pages';
import { SiteHero } from '@/site/components/site-hero';
import { ARTICLES } from '@/site/content/articles';
import { img } from '@/site/content/site';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = ARTICLES.find((x) => x.slug === slug);
  return { title: { absolute: a ? `${a.title} – IUP-Santé` : 'IUP-Santé' } };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const a = ARTICLES.find((x) => x.slug === slug);
  if (!a) notFound();
  return (
    <>
      <SiteHero
        title={a.title}
        crumbs={[{ label: 'Actualités', href: '/actualites' }, { label: 'Article' }]}
        image={img(a.cover)}
        alt=""
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#36A900] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[13px] font-extrabold text-white">
              {articleDate(a.date)}
            </span>
            <span className="rounded-full bg-[#F4EEFD] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[13px] font-bold text-[#710B83]">
              Actu santé
            </span>
          </span>
        }
      />
      <ArticleContent a={a} />
    </>
  );
}

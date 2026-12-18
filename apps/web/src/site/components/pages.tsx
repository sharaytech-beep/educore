/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { getLang, getT } from '../i18n/server';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { ARTICLES } from '../content/articles';
import { CAMPUS, RESEARCH_POLICY, img } from '../content/site';
import type { Article } from '../content/types';
import { Html, Title } from './chrome';
import { Blocks } from './formations';
import { articleDate } from './format';

const p = 'text-justify text-[15px] leading-[1.6] text-[#7a7a7a]';

function GreenRule() {
  return (
    <div className="mt-3 flex items-center gap-1.5" aria-hidden>
      <span className="size-1 rounded-full bg-[#0ABA00]" />
      <span className="size-1 rounded-full bg-[#0ABA00]" />
      <span className="h-[3px] w-16 rounded bg-[#0ABA00]" />
    </div>
  );
}

export async function CampusContent() {
  const T = await getT();
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-6">
      <p className={p}>{T(CAMPUS.intro)}</p>
      <h2 className="mt-8 text-[30px] font-medium text-[#333]">{T('Nos campus')}</h2>
      <GreenRule />
      <div className="mt-5 space-y-3">
        {CAMPUS.ours.map((t) => (
          <p key={t} className={p}>
            {T(t)}
          </p>
        ))}
      </div>
      <div className="mt-8 grid items-start gap-5 md:grid-cols-2">
        {CAMPUS.sites.map((s) => (
          <article key={s.name}>
            <span className="site-light relative block overflow-hidden ">
              <img src={s.image} alt={T(s.name)} className="aspect-[5/3] w-full object-cover" />
            </span>
            <div className="bg-[#670CD7] px-6 py-8 text-white">
              <h3 className="text-center text-[24px] font-semibold">{T(s.name)}</h3>
              <span className="mx-auto mt-4 block h-[3px] w-40 bg-[#0ABA00]" />
              <div className="mt-6 space-y-4 text-justify text-[15px] leading-[1.6]">
                {s.text.map((t) => (
                  <p key={t}>{T(t)}</p>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
      <h2 id="vie-etudiante" className="mt-12 scroll-mt-40 text-[30px] font-medium text-[#333]">
        {T('Vie étudiante')}
      </h2>
      <GreenRule />
      <div className="mt-5 space-y-3">
        {CAMPUS.life.map((t) => (
          <p key={t} className={p}>
            {T(t)}
          </p>
        ))}
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CAMPUS.traits.map((t) => (
          <div
            key={t.name}
            className="site-light relative min-h-[392px] overflow-hidden border-b-4 border-[#0ABA00]"
          >
            <img src={t.image} alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent" />
            <div className="absolute inset-x-4 bottom-6 text-white">
              <div className="flex items-center justify-between">
                <h3 className="text-[30px] font-bold">{T(t.name)}</h3>
                <ArrowRight className="size-10 stroke-[1.5] text-[#0ABA00]" />
              </div>
              <p className="mt-5 text-justify text-[15px] leading-[1.6]">{T(t.text)}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export async function ResearchPolicyContent() {
  const T = await getT();
  const r = RESEARCH_POLICY;
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      <div className="grid items-start gap-10 md:grid-cols-2">
        <div>
          <Title>{T('Préambule')}</Title>
          <p className={`mt-4 ${p}`}>{T(r.preamble)}</p>
          <Title className="mt-10">{T('Thèmatique')}</Title>
          <p className="mt-4 text-[17px] leading-[1.6] text-[#670CD7] italic">{T(r.theme)}</p>
        </div>
        <img src={r.image} alt="" className="w-full object-cover" />
      </div>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        {r.sections.map((s) => (
          <div key={s.title}>
            <Title className="!text-[26px]">{T(s.title)}</Title>
            <ul className="mt-4 list-disc space-y-2 pl-6">
              {s.items.map((t) => (
                <li key={t} className={`${p} [&_strong]:text-[#333]`}>
                  <Html html={T(t)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <img src={r.image2} alt="" className="mt-12 w-full object-cover" />
    </section>
  );
}

export async function NewsList() {
  const T = await getT();
  const lang = await getLang();
  return (
    <section className="mx-auto grid max-w-[1140px] gap-8 px-4 py-6 sm:grid-cols-2 lg:grid-cols-3">
      {ARTICLES.map((a) => (
        <article key={a.slug} className="bg-white shadow-[0_0_10px_rgba(0,0,0,0.08)]">
          <span className="site-light relative block overflow-hidden ">
            <img src={img(a.cover)} alt="" className="aspect-[16/10] w-full object-cover" />
          </span>
          <div className="p-10">
            <h2 className="text-[24px] leading-[1.25] font-medium text-[#333]">
              <Link href={`/actualites/${a.slug}`} className="hover:text-[#670CD7]">
                {T(a.title)}
              </Link>
            </h2>
            <p className="mt-6 text-[13px] text-[#999]">
              {articleDate(a.date, lang)} <span className="mx-1">•</span> {T('Aucun commentaire')}
            </p>
            <p className="mt-4 text-[16px] leading-[1.6] text-[#333]">
              {T(a.excerpt).slice(0, 110)}…
            </p>
            <Link
              href={`/actualites/${a.slug}`}
              className="mt-6 inline-block bg-[#0ABA00] px-6 py-3 text-[15px] text-white hover:bg-[#670CD7]"
            >
              {T('En savoir plus')}
            </Link>
          </div>
        </article>
      ))}
    </section>
  );
}

export function ArticleContent({ a }: { a: Article }) {
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-10">
      <div className="[&_h3]:!text-[30px]">
        <Blocks blocks={a.body} />
      </div>
    </section>
  );
}

/** Page sans contenu sur le site d'origine (Recherche, Publication, Formations continues) : bandeau seul. */
export function EmptyPage() {
  return <div className="h-12" />;
}

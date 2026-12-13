/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import {
  Activity,
  Building2,
  Globe2,
  GraduationCap,
  MapPin,
  Phone,
  Rocket,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { ARTICLES } from '../content/articles';
import { CAMPUS, RESEARCH_POLICY, SITE, img } from '../content/site';
import type { Article } from '../content/types';
import { Html, Title } from './chrome';
import { Blocks } from './formations';
import { articleDate } from './format';
import { SectionTitle } from './section-title';

const p = 'text-justify text-[15px] leading-6 text-[#7a7a7a]';

const TRAIT_ICONS: LucideIcon[] = [Globe2, Sparkles, ShieldCheck, Rocket, Activity, GraduationCap];

export function CampusContent() {
  return (
    <>
      {/* ─── Nos campus ─── */}
      <section className="mx-auto max-w-[1200px] px-5 py-14">
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <SectionTitle eyebrow="Dakar · Thiès">Nos campus</SectionTitle>
          <div className="space-y-3 text-[15.5px] leading-7 text-[#5F5866]">
            {CAMPUS.ours.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        </div>
        <div className="mt-10 grid items-stretch gap-6 md:grid-cols-2">
          {CAMPUS.sites.map((s, i) => {
            const info = SITE.campuses[i];
            return (
              <article
                key={s.name}
                className="group flex flex-col overflow-hidden rounded-[24px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_40px_rgba(37,19,45,0.13)]"
              >
                <div className="relative h-[240px] overflow-hidden sm:h-[280px]">
                  <img
                    src={s.image}
                    alt={s.name}
                    loading="lazy"
                    className="size-full object-cover transition duration-500 group-hover:scale-[1.05]"
                  />
                  <svg
                    className="absolute inset-x-0 -bottom-px h-10 w-full"
                    viewBox="0 0 400 40"
                    preserveAspectRatio="none"
                    aria-hidden
                  >
                    <path d="M0 40 L0 22 C120 44 270 2 400 14 L400 40 Z" fill="#fff" />
                  </svg>
                  <span
                    className={`absolute -bottom-5 left-7 z-10 grid size-[60px] place-items-center rounded-2xl border-4 border-white text-white shadow-[0_8px_18px_rgba(35,1,78,0.18)] ${
                      i % 2
                        ? 'bg-gradient-to-br from-[#5CCB1A] to-[#36A900]'
                        : 'bg-gradient-to-br from-[#8E16A0] to-[#710B83]'
                    }`}
                    aria-hidden
                  >
                    <Building2 className="size-7" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col px-7 pt-9 pb-7">
                  <h3 className="font-[family-name:var(--font-poppins)] text-[23px] leading-tight font-extrabold text-[#710B83]">
                    {s.name}
                  </h3>
                  <div className="mt-4 space-y-3 text-[15px] leading-7 text-[#5F5866]">
                    {s.text.map((t) => (
                      <p key={t}>{t}</p>
                    ))}
                  </div>
                  {info && (
                    <ul className="mt-auto flex flex-wrap gap-2 border-t border-[#EEE9F1] pt-5 text-[13.5px] font-semibold text-[#21172B]">
                      <li className="flex items-center gap-1.5 rounded-full bg-[#F4EEFD] px-3 py-1.5">
                        <MapPin className="size-4 text-[#710B83]" /> {info.address}
                      </li>
                      {info.phones.map((ph) => (
                        <li key={ph}>
                          <a
                            href={`tel:${ph.replace(/\s+/g, '')}`}
                            className="flex items-center gap-1.5 rounded-full bg-[#EEF9E6] px-3 py-1.5 hover:bg-[#36A900] hover:text-white"
                          >
                            <Phone className="size-4" /> {ph}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ─── Vie étudiante ─── */}
      <section
        id="vie-etudiante"
        className="scroll-mt-28 bg-gradient-to-b from-white via-[#FBF8FE] to-[#F6EFFC] pt-6 pb-20"
      >
        <div className="mx-auto max-w-[1200px] px-5">
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
            <SectionTitle eyebrow="Au quotidien">Vie étudiante</SectionTitle>
            <div className="space-y-3 text-[15.5px] leading-7 text-[#5F5866]">
              {CAMPUS.life.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          </div>
          <ul className="mt-10 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
            {CAMPUS.traits.map((t, i) => {
              const Icon = TRAIT_ICONS[i % TRAIT_ICONS.length] ?? Users;
              return (
                <li
                  key={t.name}
                  className="group flex flex-col overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)] transition duration-300 hover:-translate-y-1.5"
                >
                  <div className="relative h-[200px] overflow-hidden">
                    <img
                      src={t.image}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition duration-500 group-hover:scale-[1.06]"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-[#4C075D]/70 via-transparent to-transparent" />
                    <h3 className="absolute bottom-4 left-5 flex items-center gap-2.5 font-[family-name:var(--font-poppins)] text-[22px] font-extrabold text-white">
                      <span
                        className={`grid size-10 place-items-center rounded-xl ${i % 2 ? 'bg-[#36A900]' : 'bg-[#710B83]'}`}
                      >
                        <Icon className="size-5" />
                      </span>
                      {t.name}
                    </h3>
                  </div>
                  <p className="p-5 text-[14.5px] leading-7 text-[#5F5866]">{t.text}</p>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}

export function ResearchPolicyContent() {
  const r = RESEARCH_POLICY;
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      <div className="grid items-start gap-10 md:grid-cols-2">
        <div>
          <Title>Préambule</Title>
          <p className={`mt-4 ${p}`}>{r.preamble}</p>
          <Title className="mt-10">Thèmatique</Title>
          <p className="mt-4 text-[17px] leading-7 text-[#561C96] italic">{r.theme}</p>
        </div>
        <img src={r.image} alt="" className="w-full object-cover" />
      </div>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        {r.sections.map((s) => (
          <div key={s.title}>
            <Title className="!text-[26px]">{s.title}</Title>
            <ul className="mt-4 list-disc space-y-2 pl-6">
              {s.items.map((t) => (
                <li key={t} className={`${p} [&_strong]:text-[#333]`}>
                  <Html html={t} />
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

export function NewsList() {
  return (
    <section className="mx-auto grid max-w-[1140px] gap-8 px-4 py-6 sm:grid-cols-2 lg:grid-cols-3">
      {ARTICLES.map((a) => (
        <article key={a.slug} className="bg-white shadow-[0_0_10px_rgba(0,0,0,0.08)]">
          <img src={img(a.cover)} alt="" className="aspect-[16/10] w-full object-cover" />
          <div className="p-10">
            <h2 className="text-[24px] leading-tight font-medium text-[#333]">
              <Link href={`/actualites/${a.slug}`} className="hover:text-[#561C96]">
                {a.title}
              </Link>
            </h2>
            <p className="mt-6 text-[13px] text-[#999]">
              {articleDate(a.date)} <span className="mx-1">•</span> Aucun commentaire
            </p>
            <p className="mt-4 text-[16px] leading-6 text-[#333]">{a.excerpt.slice(0, 110)}…</p>
            <Link
              href={`/actualites/${a.slug}`}
              className="mt-6 inline-block bg-[#22A33A] px-6 py-3 text-[15px] text-white hover:bg-[#561C96]"
            >
              En savoir plus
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

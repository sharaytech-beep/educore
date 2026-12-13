/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CircleCheck,
  Clock3,
  Lightbulb,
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
import { Html } from './chrome';
import { Blocks } from './formations';
import { articleDate } from './format';
import { SectionTitle } from './section-title';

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
    <>
      <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-5 py-14 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <SectionTitle eyebrow="Recherche">Préambule</SectionTitle>
          <p className="mt-5 text-[15.5px] leading-7 text-[#5F5866]">{r.preamble}</p>
          <div className="mt-8 rounded-[22px] bg-gradient-to-br from-[#710B83] to-[#4C075D] p-6 text-white shadow-[0_14px_30px_rgba(113,11,131,0.25)]">
            <p className="flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[13px] font-extrabold tracking-[0.18em] text-[#8BDB4C] uppercase">
              <Lightbulb className="size-4" /> Thématique
            </p>
            <p className="mt-3 font-[family-name:var(--font-poppins)] text-[18px] leading-snug font-extrabold">
              {r.theme}
            </p>
          </div>
        </div>
        <div className="relative mx-3">
          <span
            className="absolute -top-3 -right-3 size-24 rotate-6 rounded-[22px] bg-[#36A900]"
            aria-hidden
          />
          <span
            className="absolute -bottom-3 -left-3 size-28 -rotate-6 rounded-[26px] bg-[#710B83]"
            aria-hidden
          />
          <img
            src={r.image}
            alt=""
            className="relative w-full rounded-[24px] border-[6px] border-white object-cover shadow-[0_18px_40px_rgba(37,19,45,0.16)]"
          />
        </div>
      </section>
      <section className="bg-gradient-to-b from-white via-[#FBF8FE] to-[#F6EFFC] pt-4 pb-20">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-5 md:grid-cols-2">
          {r.sections.map((sec, i) => (
            <article
              key={sec.title}
              className="rounded-[22px] border border-[#EEE9F1] bg-white p-7 shadow-[0_10px_28px_rgba(37,19,45,0.07)]"
            >
              <h2 className="flex items-center gap-3 font-[family-name:var(--font-poppins)] text-[21px] leading-tight font-extrabold text-[#4C075D]">
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-xl text-[16px] text-white ${i % 2 ? 'bg-[#36A900]' : 'bg-[#710B83]'}`}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                {sec.title}
              </h2>
              <ul className="mt-5 space-y-3">
                {sec.items.map((t) => (
                  <li
                    key={t}
                    className="flex gap-3 text-[15px] leading-7 text-[#5F5866] [&_strong]:font-bold [&_strong]:text-[#4C075D]"
                  >
                    <CircleCheck className="mt-1 size-5 shrink-0 text-[#36A900]" />
                    <span>
                      <Html html={t} />
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <img
          src={r.image2}
          alt=""
          loading="lazy"
          className="mx-auto mt-10 aspect-[21/9] w-[calc(100%-2.5rem)] max-w-[1160px] rounded-[24px] object-cover shadow-[0_14px_36px_rgba(37,19,45,0.1)]"
        />
      </section>
    </>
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
              <Link href={`/actualites/${a.slug}`} className="hover:text-[#710B83]">
                {a.title}
              </Link>
            </h2>
            <p className="mt-6 text-[13px] text-[#999]">
              {articleDate(a.date)} <span className="mx-1">•</span> Aucun commentaire
            </p>
            <p className="mt-4 text-[16px] leading-6 text-[#333]">{a.excerpt.slice(0, 110)}…</p>
            <Link
              href={`/actualites/${a.slug}`}
              className="mt-6 inline-block bg-[#36A900] px-6 py-3 text-[15px] text-white hover:bg-[#710B83]"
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
  const others = ARTICLES.filter((x) => x.slug !== a.slug).slice(0, 3);
  return (
    <>
      <section className="mx-auto max-w-[860px] px-5 pt-12 pb-14">
        <article className="rounded-[26px] border border-[#EEE9F1] bg-white p-6 shadow-[0_14px_36px_rgba(37,19,45,0.08)] sm:p-10">
          <Blocks blocks={a.body} />
        </article>
        <Link
          href="/actualites"
          className="group mt-8 inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-[#710B83] hover:text-[#36A900]"
        >
          <ArrowLeft className="size-4 transition group-hover:-translate-x-1" /> Toutes les
          actualités
        </Link>
      </section>
      {others.length > 0 && (
        <section className="bg-gradient-to-b from-white to-[#F6EFFC] pb-20">
          <div className="mx-auto max-w-[1200px] px-5">
            <SectionTitle eyebrow="Actu santé">À lire aussi</SectionTitle>
            <ul className="mt-8 grid gap-[18px] md:grid-cols-3">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link
                    href={`/actualites/${o.slug}`}
                    className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)] transition duration-300 hover:-translate-y-1.5"
                  >
                    <img
                      src={img(o.cover)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/10] w-full object-cover"
                    />
                    <div className="p-5">
                      <p className="flex items-center gap-1.5 text-[12px] font-extrabold tracking-wide text-[#36A900] uppercase">
                        <CalendarDays className="size-3.5" /> {articleDate(o.date)}
                      </p>
                      <h3 className="mt-2 font-[family-name:var(--font-poppins)] text-[16px] leading-snug font-extrabold text-[#4C075D] group-hover:text-[#710B83]">
                        {o.title}
                      </h3>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

/**
 * Rubrique encore sans contenu sur le site d'origine (Recherche, Publication, Formations continues) : on le dit
 * franchement et on oriente vers des pages qui existent, sans rien inventer.
 */
export function EmptyPage({
  links = [
    { href: '/formations', label: 'Nos formations' },
    { href: '/actualites', label: 'Actualités' },
  ],
}: {
  links?: Array<{ href: string; label: string }>;
}) {
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14">
      <div className="relative overflow-hidden rounded-[26px] border border-[#EEE9F1] bg-gradient-to-br from-white to-[#F8F3FD] p-8 text-center shadow-[0_14px_36px_rgba(37,19,45,0.08)] sm:p-12">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-[#F4EEFD] text-[#710B83]">
          <Clock3 className="size-8" />
        </span>
        <h2 className="mt-5 font-[family-name:var(--font-poppins)] text-[24px] font-extrabold text-[#4C075D]">
          Cette rubrique sera bientôt enrichie
        </h2>
        <p className="mx-auto mt-3 max-w-[520px] text-[15.5px] leading-7 text-[#5F5866]">
          Les contenus de cette page seront publiés prochainement par l’IUP-Santé. En attendant,
          découvrez nos autres pages.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {links.map((l, i) => (
            <Link
              key={l.href}
              href={l.href}
              className={`inline-flex items-center gap-2 rounded-full px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold transition hover:-translate-y-0.5 ${
                i === 0
                  ? 'bg-gradient-to-r from-[#36A900] to-[#278500] text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)]'
                  : 'border-2 border-[#710B83] text-[#710B83] hover:bg-[#710B83] hover:text-white'
              }`}
            >
              {l.label} <ArrowRight className="size-4" />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

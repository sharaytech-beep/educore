/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  Activity,
  ArrowRight,
  Award,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  FlaskConical,
  Globe2,
  GraduationCap,
  HandHeart,
  MapPin,
  Medal,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ARTICLES } from '../content/articles';
import { FORMATIONS } from '../content/formations';
import { COUNTERS, FORMATION_PHOTOS, SITE, SLIDES, img, photo } from '../content/site';
import { getDict } from '../i18n/server';
import { CountUp } from './effects';
import { HeroSlider } from './hero-slider';
import { FeaturedFormations, HomeFormations } from './home-formations';
import { articleDate } from './format';

const wrap = 'mx-auto max-w-[1200px] px-5';
const heading = 'font-[family-name:var(--font-poppins)]';
const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties;
/** Carte du prototype : bordure fine, ombre très légère, coins de 16 px. */
const card = 'rounded-2xl border border-[#ECE8EF] bg-white shadow-[0_5px_16px_rgba(40,19,46,0.05)]';

/** Silhouette de ville stylisée (immeubles, dôme, minaret, arche) pour le fond de la présentation. */
function Skyline({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 640 180"
      preserveAspectRatio="xMidYMax meet"
      fill="currentColor"
      aria-hidden
    >
      <rect x="0" y="120" width="40" height="60" rx="2" />
      <rect x="46" y="90" width="34" height="90" rx="2" />
      <rect x="86" y="70" width="46" height="110" rx="2" />
      <rect x="138" y="110" width="30" height="70" rx="2" />
      <path d="M176 180 V128 A44 44 0 0 1 264 128 V180 Z" />
      <rect x="216" y="70" width="8" height="40" />
      <rect x="282" y="40" width="14" height="140" />
      <path d="M280 40 L289 6 L298 40 Z" />
      <rect x="276" y="56" width="26" height="8" rx="2" />
      <rect x="306" y="100" width="40" height="80" rx="2" />
      <path d="M356 180 V112 H450 V180 H430 V140 A23 23 0 0 0 384 140 V180 Z" />
      <rect x="350" y="100" width="106" height="14" rx="3" />
      <rect x="464" y="80" width="36" height="100" rx="2" />
      <rect x="506" y="58" width="44" height="122" rx="2" />
      <rect x="556" y="104" width="34" height="76" rx="2" />
      <rect x="596" y="128" width="44" height="52" rx="2" />
    </svg>
  );
}

/** Titre de section du prototype : tiret vert, titre violet foncé, lien vert à droite. */
function Heading({ title, link }: { title: string; link: { href: string; label: string } }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3.5">
        <span className="h-[5px] w-10 rounded-full bg-[#36A900]" aria-hidden />
        <h2 className={`${heading} text-[24px] font-extrabold text-[#4C075D] md:text-[28px]`}>
          {title}
        </h2>
      </div>
      <Link
        href={link.href}
        className={`${heading} group inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-[#36A900] hover:text-[#2E9100]`}
      >
        {link.label} <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </Link>
    </div>
  );
}

const ABOUT_ICONS: LucideIcon[] = [BadgeCheck, Award, MapPin, BookOpen];

const STRENGTH_ICONS: LucideIcon[] = [GraduationCap, FlaskConical, UsersRound, Globe2];

const FIGURE_ICONS: Record<string, LucideIcon> = {
  Etudiants: Users,
  Enseignants: GraduationCap,
  Diplômés: Medal,
  Nationalités: Globe2,
  Partenaires: HandHeart,
  Insertion: Activity,
};

export async function HomePage() {
  const { t } = await getDict();
  const h = t.home;
  const figures = publishedFigures();
  const news = ARTICLES.slice(0, 3);
  const level = (name: string, professional: boolean) =>
    professional
      ? t.formations.professionalLevel
      : name.startsWith('Master')
        ? h.levelMaster
        : h.levelLicence;
  const formationCards = FORMATIONS.map((f) => {
    const professional = f.kind !== 'universitaire';
    return {
      slug: f.slug,
      name: f.name,
      option: f.option,
      subtitle: f.option ?? level(f.name, professional),
      image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
      duration: f.info.find((i) => i.label === 'Durée')?.value,
      level: level(f.name, professional),
      mode: f.info.find((i) => i.label === 'Formation initiale')?.value,
      professional,
    };
  });
  // Formations à la une : les formations universitaires, avec le début de leur présentation officielle.
  const featuredItems = FORMATIONS.filter((f) => f.kind === 'universitaire').map((f) => {
    const intro = f.presentation.find((b) => b.t === 'p');
    return {
      ...formationCards.find((c) => c.slug === f.slug)!,
      summary: intro && 'html' in intro ? intro.html.replace(/<[^>]+>/g, '') : undefined,
    };
  });
  const youtube = SITE.social.find((s) => s.icon === 'youtube')?.href ?? '/actualites';

  return (
    <>
      {/* ─── Hero : accroche à gauche, diaporama découpé en biais à droite ─── */}
      <HeroSlider
        videoHref={youtube}
        slides={SLIDES.map((sl) => ({
          ...sl,
          title: h.slides[sl.title] ?? sl.title,
          subtitle: h.slides[sl.subtitle] ?? sl.subtitle,
        }))}
      />

      {/* ─── Les quatre piliers ─── */}
      <section className={`${wrap} mt-5`}>
        <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {STRENGTH_ICONS.map((Icon, i) => {
            const [title, text] = h.strengths[i] ?? ['', ''];
            return (
              <li
                key={title}
                data-reveal
                style={delay(i * 80)}
                className={`${card} flex gap-3.5 p-[18px]`}
              >
                <Icon className="size-7 shrink-0 stroke-[1.6] text-[#36A900]" />
                <div>
                  <h3 className={`${heading} text-[14.5px] font-extrabold text-[#4C075D]`}>
                    {title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[1.45] text-[#69636E]">{text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ─── Nos formations : introduction, formation à la une, cartes ─── */}
      <section className="mt-12 bg-gradient-to-b from-[#FAF7FC] to-white pt-10 pb-14">
        <div className="mx-auto max-w-[1320px] px-5">
          <div className="grid items-center gap-10 rounded-[30px] bg-white p-6 shadow-[0_18px_50px_rgba(35,1,78,0.07)] ring-1 ring-[#F1ECF5] sm:p-8 lg:grid-cols-[32%_1fr] lg:gap-10">
            <div data-reveal="left">
              <p
                className={`${heading} flex items-center gap-3 text-[15px] font-extrabold tracking-[0.5px] text-[#278500] uppercase`}
              >
                <span className="h-1 w-[38px] rounded-full bg-[#36A900]" aria-hidden />
                {h.formationsTitle}
              </p>
              <h2
                className={`${heading} my-4 text-[30px] leading-[1.12] font-extrabold tracking-[-1px] text-balance text-[#4C075D] lg:text-[clamp(28px,2.6vw,38px)]`}
              >
                {h.formationsHeadline}
              </h2>
              <span
                className="block h-[5px] w-[150px] -rotate-2 rounded-full bg-[#36A900]"
                aria-hidden
              />
              <p className="mt-4 max-w-[430px] text-[16.5px] leading-[1.55] text-[#514A5B]">
                {h.formationsLead}
              </p>
              <dl className="mt-7 flex flex-wrap gap-x-4 gap-y-3">
                {[
                  {
                    icon: GraduationCap,
                    value: String(FORMATIONS.length),
                    label: h.formationsCount,
                  },
                  ...figures
                    .filter((c) => c.label === 'Etudiants' || c.label === 'Insertion')
                    .map((c) => ({
                      icon: FIGURE_ICONS[c.label] ?? Activity,
                      value: c.value,
                      label: h.figures[c.label] ?? c.label.toLowerCase(),
                    })),
                ].map(({ icon: Icon, value, label }) => (
                  <div
                    key={label}
                    className="flex items-center gap-2.5 border-[#EEE9F1] pr-5 [&:not(:last-child)]:border-r"
                  >
                    <Icon className="size-7 stroke-[1.6] text-[#36A900]" />
                    <div>
                      <dd
                        className={`${heading} text-[23px] leading-none font-extrabold text-[#710B83]`}
                      >
                        <CountUp value={value} />
                      </dd>
                      <dt className="mt-1 text-[12px] text-[#21172B]">{label}</dt>
                    </div>
                  </div>
                ))}
              </dl>
            </div>

            <div data-reveal="right">
              <FeaturedFormations items={featuredItems} />
            </div>
          </div>

          <HomeFormations items={formationCards} />
        </div>
      </section>

      {/* ─── Présentation de l'IUP-Santé : photos encadrées, texte, points forts, ville en fond ─── */}
      <section className="relative isolate overflow-hidden bg-gradient-to-b from-white via-[#FBF8FE] to-[#F6EFFC] pt-16 pb-40">
        <Skyline className="absolute right-[4%] bottom-16 -z-10 hidden h-44 w-[46%] text-[#E4D5F5] lg:block" />
        <svg
          className="absolute inset-x-0 bottom-0 -z-10 h-28 w-full"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="about-violet" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#E9DCF7" />
              <stop offset="0.6" stopColor="#B57BD8" />
              <stop offset="1" stopColor="#5E0A72" />
            </linearGradient>
            <linearGradient id="about-green" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#C9F28F" stopOpacity="0" />
              <stop offset="1" stopColor="#36A900" />
            </linearGradient>
          </defs>
          <path
            d="M0 95 C320 60 620 110 900 92 C1120 78 1300 40 1440 20 L1440 120 L0 120 Z"
            fill="url(#about-violet)"
            opacity="0.55"
          />
          <path
            d="M760 112 C1000 100 1250 60 1440 0 L1440 26 C1260 80 1020 112 760 120 Z"
            fill="url(#about-green)"
          />
          <path d="M1000 120 C1180 100 1320 70 1440 40 L1440 120 Z" fill="#5E0A72" />
        </svg>

        <div className="mx-auto grid max-w-[1320px] items-center gap-12 px-5 lg:grid-cols-[1.1fr_1fr] xl:grid-cols-[1.15fr_1.1fr_0.72fr] xl:gap-10">
          {/* Photos */}
          <div data-reveal="left" className="relative px-3 pt-5 pb-24 sm:pb-28">
            <span
              className="absolute top-0 left-0 h-[62%] w-[68%] -rotate-6 rounded-[44px] bg-gradient-to-br from-[#A6E84B] to-[#36A900]"
              aria-hidden
            />
            <span
              className="absolute top-8 right-0 h-[74%] w-[45%] rotate-3 rounded-[44px] bg-gradient-to-br from-[#8E16A0] to-[#4C075D]"
              aria-hidden
            />
            <img
              src={photo('institut-facade')}
              alt="Bâtiment de l’IUP-Santé"
              loading="lazy"
              className="relative aspect-[4/3] w-full -rotate-1 rounded-[36px] border-[6px] border-white object-cover shadow-[0_24px_50px_rgba(35,1,78,0.18)]"
            />
            <div className="absolute right-8 bottom-0 left-0 grid rotate-1 grid-cols-3 gap-3 rounded-[28px] bg-white p-3 shadow-[0_18px_40px_rgba(35,1,78,0.14)]">
              {['campus-tp-soins', 'formation-biologie', 'campus-etudiantes'].map((name) => (
                <img
                  key={name}
                  src={photo(name)}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                />
              ))}
            </div>
          </div>

          {/* Texte */}
          <div data-reveal>
            <p
              className={`${heading} flex items-center gap-3 text-[14px] font-extrabold tracking-[0.6px] text-[#710B83] uppercase`}
            >
              <span className="h-[5px] w-14 rounded-full bg-[#36A900]" aria-hidden />
              {h.aboutEyebrow}
            </p>
            <h2
              className={`${heading} mt-4 text-[30px] leading-[1.15] font-extrabold tracking-[-0.8px] text-[#710B83] md:text-[38px]`}
            >
              {h.aboutTitle1} {h.aboutTitle2}
            </h2>
            <svg className="mt-2 ml-8 h-4 w-72" viewBox="0 0 300 16" aria-hidden>
              <path
                d="M2 12 C90 2 200 2 298 9"
                fill="none"
                stroke="#36A900"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
            <p className="mt-5 text-[17px] leading-[1.65] text-[#2B2335] md:text-[18.5px]">
              {h.aboutText}
            </p>
            <Link
              href="/institut"
              className={`${heading} group mt-8 inline-flex items-center gap-4 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-9 py-4 text-[17px] font-extrabold text-white shadow-[0_14px_30px_rgba(54,169,0,0.35)] transition hover:-translate-y-0.5`}
            >
              {t.formations.more}{' '}
              <ArrowRight className="size-5 transition group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Points forts */}
          <ul
            data-reveal="right"
            className="rounded-[28px] bg-white/90 p-4 shadow-[0_18px_44px_rgba(35,1,78,0.09)] ring-1 ring-[#F0E9F6] backdrop-blur lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-x-6 xl:col-span-1 xl:block"
          >
            {ABOUT_ICONS.map((Icon, i) => (
              <li
                key={i}
                className="flex items-center gap-4 border-b border-[#EFE8F5] px-1 py-3.5 last:border-0 lg:[&:nth-last-child(2)]:border-0 xl:[&:nth-last-child(2)]:border-b"
              >
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#F6EEFC] to-[#EBDDF8] text-[#710B83]">
                  <Icon
                    className={`size-7 stroke-[1.6] ${i % 2 ? 'text-[#36A900]' : 'text-[#710B83]'}`}
                  />
                </span>
                <span
                  className={`${heading} text-[16px] leading-snug font-extrabold text-[#2A0B52]`}
                >
                  {h.aboutPoints[i]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Les quatre piliers ─── */}
      <section className={`${wrap} mt-5`}>
        <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {STRENGTH_ICONS.map((Icon, i) => {
            const [title, text] = h.strengths[i] ?? ['', ''];
            return (
              <li
                key={title}
                data-reveal
                style={delay(i * 80)}
                className={`${card} flex gap-3.5 p-[18px]`}
              >
                <Icon className="size-7 shrink-0 stroke-[1.6] text-[#36A900]" />
                <div>
                  <h3 className={`${heading} text-[14.5px] font-extrabold text-[#4C075D]`}>
                    {title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-[1.45] text-[#69636E]">{text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ─── Nos formations : introduction, formation à la une, cartes ─── */}
      <section className="mt-12 bg-gradient-to-b from-[#FAF7FC] to-white pt-10 pb-14">
        <div className="mx-auto max-w-[1320px] px-5">
          <div className="grid items-center gap-10 rounded-[30px] bg-white p-6 shadow-[0_18px_50px_rgba(35,1,78,0.07)] ring-1 ring-[#F1ECF5] sm:p-8 lg:grid-cols-[32%_1fr] lg:gap-10">
            <div data-reveal="left">
              <p
                className={`${heading} flex items-center gap-3 text-[15px] font-extrabold tracking-[0.5px] text-[#278500] uppercase`}
              >
                <span className="h-1 w-[38px] rounded-full bg-[#36A900]" aria-hidden />
                {h.formationsTitle}
              </p>
              <h2
                className={`${heading} my-4 text-[30px] leading-[1.12] font-extrabold tracking-[-1px] text-balance text-[#4C075D] lg:text-[clamp(28px,2.6vw,38px)]`}
              >
                {h.formationsHeadline}
              </h2>
              <span
                className="block h-[5px] w-[150px] -rotate-2 rounded-full bg-[#36A900]"
                aria-hidden
              />
              <p className="mt-4 max-w-[430px] text-[16.5px] leading-[1.55] text-[#514A5B]">
                {h.formationsLead}
              </p>
              <dl className="mt-7 flex flex-wrap gap-x-4 gap-y-3">
                {[
                  {
                    icon: GraduationCap,
                    value: String(FORMATIONS.length),
                    label: h.formationsCount,
                  },
                  ...figures
                    .filter((c) => c.label === 'Etudiants' || c.label === 'Insertion')
                    .map((c) => ({
                      icon: FIGURE_ICONS[c.label] ?? Activity,
                      value: c.value,
                      label: h.figures[c.label] ?? c.label.toLowerCase(),
                    })),
                ].map(({ icon: Icon, value, label }) => (
                  <div
                    key={label}
                    className="flex items-center gap-2.5 border-[#EEE9F1] pr-5 [&:not(:last-child)]:border-r"
                  >
                    <Icon className="size-7 stroke-[1.6] text-[#36A900]" />
                    <div>
                      <dd
                        className={`${heading} text-[23px] leading-none font-extrabold text-[#710B83]`}
                      >
                        <CountUp value={value} />
                      </dd>
                      <dt className="mt-1 text-[12px] text-[#21172B]">{label}</dt>
                    </div>
                  </div>
                ))}
              </dl>
            </div>

            <div data-reveal="right">
              <FeaturedFormations items={featuredItems} />
            </div>
          </div>

          <HomeFormations items={formationCards} />
        </div>
      </section>

      {/* ─── À propos : photo, texte, points forts ─── */}
      <section
        className={`${wrap} grid items-center gap-7 pt-14 md:grid-cols-2 lg:grid-cols-[1.1fr_1fr_0.7fr]`}
      >
        <img
          src={photo('institut-facade')}
          alt="Bâtiment de l’IUP-Santé"
          loading="lazy"
          data-reveal="left"
          className="h-[240px] w-full rounded-2xl object-cover lg:h-[260px]"
        />
        <div data-reveal>
          <p
            className={`${heading} flex items-center gap-3 text-[11.5px] font-extrabold tracking-[1.3px] text-[#710B83] uppercase`}
          >
            <span className="h-[3px] w-6 rounded-full bg-[#710B83]" aria-hidden />
            {h.aboutEyebrow}
          </p>
          <h2
            className={`${heading} mt-2.5 text-[23px] leading-[1.2] font-extrabold text-[#4C075D]`}
          >
            {h.aboutTitle1} {h.aboutTitle2}
          </h2>
          <p className="mt-3 text-[14px] leading-[1.6] text-[#69636E]">{h.aboutText}</p>
          <Link
            href="/institut"
            className={`${heading} group mt-4 inline-flex items-center gap-3 rounded-full bg-[#36A900] px-6 py-3 text-[13.5px] font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-[#2E9100]`}
          >
            {t.formations.more}{' '}
            <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
        </div>
        <ul data-reveal="right" className={`${card} px-4 py-2.5 md:col-span-2 lg:col-span-1`}>
          {ABOUT_ICONS.map((Icon, i) => (
            <li
              key={i}
              className="flex items-center gap-3 border-b border-[#ECE8EF] py-3 text-[13px] font-bold text-[#4C075D] last:border-0"
            >
              <Icon className="size-5 shrink-0 text-[#36A900]" />
              {h.aboutPoints[i]}
            </li>
          ))}
        </ul>
      </section>

      {/* ─── L'IUP-Santé en chiffres ─── */}
      {figures.length > 0 && (
        <section className={`${wrap} pt-8`}>
          <dl
            data-reveal
            className="grid grid-cols-2 items-stretch overflow-hidden rounded-[17px] border border-[#ECE8EF] bg-[#FBF9FC] sm:grid-cols-3 lg:grid-cols-[1.15fr_repeat(6,1fr)]"
          >
            <div
              className={`${heading} col-span-2 flex items-center bg-[#710B83] p-5 text-[19px] leading-tight font-extrabold text-white sm:col-span-3 lg:col-span-1`}
            >
              {h.figuresBand[0]}
              <br className="hidden lg:block" /> {h.figuresBand[1]}
            </div>
            {figures.map((c) => {
              const Icon = FIGURE_ICONS[c.label] ?? Activity;
              return (
                <div
                  key={c.label}
                  className="flex flex-col items-center justify-center border-r border-b border-[#ECE8EF] px-2 py-4 text-center lg:border-b-0 lg:last:border-r-0"
                >
                  <Icon className="size-6 stroke-[1.6] text-[#36A900]" />
                  <dd
                    className={`${heading} mt-1 text-[22px] leading-tight font-extrabold text-[#4C075D]`}
                  >
                    <CountUp value={c.value} />
                  </dd>
                  <dt className="text-[11.5px] text-[#69636E]">
                    {h.figures[c.label] ?? c.label.toLowerCase()}
                  </dt>
                </div>
              );
            })}
          </dl>
        </section>
      )}

      {/* ─── Actualités et événements ─── */}
      {news.length > 0 && (
        <section className={`${wrap} pt-14`}>
          <Heading
            title={`${h.newsBand[0]} ${h.newsBand[1]}`}
            link={{ href: '/actualites', label: h.newsAllShort }}
          />
          <ul className="grid gap-[18px] md:grid-cols-3">
            {news.map((a, i) => (
              <li key={a.slug} data-reveal style={delay(i * 100)}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className={`${card} group flex h-full flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(40,19,46,0.12)]`}
                >
                  <img
                    src={img(a.cover)}
                    alt=""
                    loading="lazy"
                    className="h-[190px] w-full object-cover md:h-[170px]"
                  />
                  <div className="px-4 py-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#36A900] uppercase">
                      <CalendarDays className="size-3.5" /> {articleDate(a.date)}
                    </p>
                    <h3
                      className={`${heading} mt-2 line-clamp-3 text-[15px] leading-[1.3] font-extrabold text-[#4C075D] group-hover:text-[#710B83]`}
                    >
                      {a.title}
                    </h3>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ─── Bandeau admissions ─── */}
      <section className={`${wrap} my-9`}>
        <div
          data-reveal
          className="flex flex-col items-start gap-5 rounded-[18px] bg-[linear-gradient(105deg,#710B83,#8C159B_72%,#36A900_72%)] px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8"
        >
          <GraduationCap className="size-9 shrink-0" />
          <div>
            <h2 className={`${heading} text-[24px] leading-tight font-extrabold`}>
              {h.admissionsTitle}
            </h2>
            <p className="mt-1.5 text-[13.5px] text-white/90">{h.admissionsText}</p>
          </div>
          <Link
            href="/admission"
            className={`${heading} group inline-flex shrink-0 items-center gap-3 rounded-full bg-white px-6 py-3 text-[13.5px] font-extrabold text-[#710B83] transition hover:-translate-y-0.5 sm:ml-auto`}
          >
            {h.admissionsButton}{' '}
            <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
        </div>
      </section>
    </>
  );
}

/** Chiffres publiés par l'institut (les compteurs vides ou à zéro du site d'origine sont écartés). */
const publishedFigures = () => COUNTERS.filter((c) => c.value && !/^0+%?$/.test(c.value));

/** Chiffres clés publiés par l'institut (accueil, Qui sommes-nous, Mission – Vision – Valeurs) ; rien d'inventé. */
export async function KeyFigures() {
  const { t } = await getDict();
  const figures = publishedFigures();
  if (figures.length === 0) return null;
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-r from-[#3B0F73] via-[#561C96] to-[#2A0B52] text-white">
      <div
        className="site-crosses absolute inset-0 -z-10 [mask-image:none] opacity-70"
        aria-hidden
      />
      <span
        className="site-blob absolute -top-20 right-[20%] -z-10 size-[280px] rounded-full bg-[#22A33A]/30"
        aria-hidden
      />
      <div className={`${wrap} flex flex-col gap-6 py-10 lg:flex-row lg:items-center`}>
        <h2
          className={`${heading} shrink-0 text-[26px] font-bold lg:border-r lg:border-white/25 lg:pr-10`}
        >
          {t.home.figuresTitle}
        </h2>
        <dl className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {figures.map((c, i) => {
            const Icon = FIGURE_ICONS[c.label] ?? Activity;
            return (
              <div
                key={c.label}
                className="group flex items-center gap-3"
                data-reveal
                style={delay(i * 90)}
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/15 transition duration-300 group-hover:scale-110 group-hover:bg-[#22A33A]">
                  <Icon className="size-6 text-[#7BEA72] transition group-hover:text-white" />
                </span>
                <div>
                  <dd className={`${heading} text-[26px] leading-none font-bold`}>
                    <CountUp value={c.value} />
                  </dd>
                  <dt className="mt-1 text-[13px] text-white/80">
                    {t.home.figures[c.label] ?? c.label.toLowerCase()}
                  </dt>
                </div>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}

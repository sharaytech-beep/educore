/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  FlaskConical,
  Globe2,
  GraduationCap,
  HandHeart,
  HeartPulse,
  Lightbulb,
  Medal,
  Music,
  ShieldPlus,
  Trophy,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { ARTICLES } from '../content/articles';
import { FORMATIONS } from '../content/formations';
import {
  CAMPUS_LIFE,
  COUNTERS,
  FORMATION_PHOTOS,
  RESEARCH,
  SLIDES,
  img,
  photo,
} from '../content/site';
import { getDict } from '../i18n/server';
import { CountUp } from './effects';
import { HeroSlider } from './hero-slider';
import { articleDate, monthlyFee } from './format';

const wrap = 'mx-auto max-w-[1200px] px-5';
const heading = 'font-[family-name:var(--font-poppins)]';
const delay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as CSSProperties;

/** Titre de section : trait vert, titre violet, sous-titre et lien à droite. */
function SectionHead({
  title,
  intro,
  link,
}: {
  title: string;
  intro?: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <h2
          className={`${heading} flex items-center gap-4 text-[28px] font-bold text-[#561C96] md:text-[32px]`}
        >
          <span className="h-[4px] w-10 rounded-full bg-[#22A33A]" aria-hidden />
          {title}
        </h2>
        {intro && <p className="text-[15px] text-[#54595F]">{intro}</p>}
      </div>
      {link && <GreenLink href={link.href}>{link.label}</GreenLink>}
    </div>
  );
}

function GreenLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`${heading} group inline-flex items-center gap-2 border-b-2 border-[#22A33A] pb-0.5 text-[14px] font-semibold text-[#2A0B52] hover:text-[#561C96]`}
    >
      {children}
      <ArrowRight className="size-4 transition group-hover:translate-x-1" />
    </Link>
  );
}

function OutlineButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`${heading} inline-flex items-center gap-2 rounded-full border-2 border-[#22A33A] bg-white px-6 py-3 text-[14px] font-semibold text-[#18862F] transition hover:bg-[#22A33A] hover:text-white`}
    >
      {children}
    </Link>
  );
}

function IconTile({ icon: Icon, light }: { icon: LucideIcon; light?: boolean }) {
  return (
    <span
      className={`grid size-11 shrink-0 place-items-center rounded-xl transition duration-300 group-hover:-rotate-6 group-hover:scale-110 ${
        light
          ? 'bg-white/15 text-white'
          : 'bg-[#F1E8FD] text-[#561C96] group-hover:bg-[#561C96] group-hover:text-white'
      }`}
    >
      <Icon className="size-5" />
    </span>
  );
}

const FEATURES: Array<[LucideIcon, string]> = [
  [GraduationCap, 'Formation de qualité'],
  [FlaskConical, 'Recherche et innovation'],
  [UsersRound, 'Impact sur la santé'],
  [Globe2, 'Ouverture internationale'],
];

const RESEARCH_ICONS: LucideIcon[] = [Award, Lightbulb, HeartPulse];

const LIFE_ICONS: Record<string, LucideIcon> = {
  'Vie étudiante': GraduationCap,
  'Vie associative': HandHeart,
  'Vie culturelle': Music,
  Sport: Trophy,
  'Santé et prévention': ShieldPlus,
};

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
  const formations = FORMATIONS.filter((f) => f.kind === 'universitaire').slice(0, 4);
  const universityCount = FORMATIONS.filter((f) => f.kind === 'universitaire').length;
  const professionalCount = FORMATIONS.length - universityCount;
  const life = [
    { label: 'Vie étudiante', image: photo('campus-cours') },
    ...CAMPUS_LIFE.map((c) => ({ label: c.label, image: c.image })),
  ];
  const news = ARTICLES.slice(0, 3);

  return (
    <>
      {/* ─── Hero : diaporama et chiffres clés ─── */}
      <HeroSlider
        slides={SLIDES.map((sl) => ({
          ...sl,
          title: h.slides[sl.title] ?? sl.title,
          subtitle: h.slides[sl.subtitle] ?? sl.subtitle,
        }))}
        stats={figures.map((c) => ({
          value: c.value,
          label: h.figures[c.label] ?? c.label.toLowerCase(),
        }))}
        icons={figures.map((c) => {
          const Icon = FIGURE_ICONS[c.label] ?? Activity;
          return <Icon key={c.label} className="size-5" />;
        })}
      />

      {/* ─── Présentation ─── */}
      <section className={`${wrap} grid items-center gap-14 py-20 lg:grid-cols-[0.95fr_1.05fr]`}>
        <div className="relative pt-4 pl-4" data-reveal="left">
          <span className="absolute top-0 left-0 h-24 w-24 rounded-xl bg-[#561C96]" aria-hidden />
          <span
            className="site-dots absolute -right-6 -bottom-10 h-40 w-40 rounded-full"
            aria-hidden
          />
          <img
            src={photo('institut-facade')}
            alt="Bâtiment de l’IUP-Santé"
            loading="lazy"
            className="relative aspect-[4/3] w-full rounded-2xl object-cover shadow-[0_18px_40px_rgba(35,1,78,0.15)]"
          />
          <span
            className="absolute right-0 -bottom-3 left-10 h-3 rounded-b-2xl bg-[#22A33A]"
            aria-hidden
          />
          <div className="site-float absolute -bottom-8 left-0 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-[#561C96] to-[#3B0F73] px-6 py-4 text-white shadow-[0_18px_36px_rgba(86,28,150,0.4)]">
            <Award className="size-9 text-[#7BEA72]" />
            <div className={heading}>
              <p className="text-[14px]">{h.moreThan}</p>
              <p className="text-[28px] leading-none font-bold">{h.years}</p>
              <p className="text-[14px]">{h.experience}</p>
            </div>
          </div>
        </div>
        <div data-reveal="right">
          <p
            className={`${heading} flex items-center gap-3 text-[13px] font-semibold tracking-[3px] text-[#18862F] uppercase`}
          >
            <span className="h-[3px] w-8 rounded-full bg-[#22A33A]" aria-hidden />
            {h.aboutEyebrow}
          </p>
          <h2
            className={`${heading} mt-4 text-[30px] leading-tight font-bold text-[#561C96] md:text-[36px]`}
          >
            {h.aboutTitle1} <span className="text-[#22A33A]">{h.aboutTitle2}</span>
          </h2>
          <p className="mt-5 text-[16px] leading-7 text-[#333]">{h.aboutText}</p>
          <ul className="mt-7 grid grid-cols-2 gap-5 sm:grid-cols-4">
            {FEATURES.map(([icon, label], i) => (
              <li key={label} className="group flex items-center gap-3">
                <IconTile icon={icon} />
                <span className="text-[14px] leading-snug text-[#2A0B52]">
                  {h.features[i] ?? label}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <OutlineButton href="/institut">
              {h.aboutMore} <ArrowRight className="size-4" />
            </OutlineButton>
          </div>
        </div>
      </section>

      {/* ─── Formations ─── */}
      <section className="relative isolate overflow-hidden bg-[#FAF7FE] py-24">
        <span
          className="site-blob absolute -top-24 -left-32 -z-10 size-[420px] rounded-full bg-[#E9DCFB]/70"
          aria-hidden
        />
        <span
          className="site-dots absolute right-6 bottom-10 -z-10 h-40 w-40 rounded-full"
          aria-hidden
        />
        <div className={`${wrap} grid gap-12 lg:grid-cols-[0.8fr_2fr]`}>
          <div className="lg:sticky lg:top-32 lg:self-start" data-reveal="left">
            <p
              className={`${heading} flex items-center gap-3 text-[13px] font-semibold tracking-[3px] text-[#18862F] uppercase`}
            >
              <span className="h-[3px] w-8 rounded-full bg-[#22A33A]" aria-hidden />
              {t.formations.crumb}
            </p>
            <h2
              className={`${heading} mt-4 text-[32px] leading-tight font-bold text-[#561C96] md:text-[40px]`}
            >
              {h.formationsTitle}
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#54595F]">{h.formationsIntro}</p>
            <dl className="mt-8 grid grid-cols-2 gap-3">
              {[
                [universityCount, t.formations.university],
                [professionalCount, t.formations.professional],
              ].map(([count, label]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-[#E7DDF6] bg-white px-4 py-4 shadow-[0_8px_24px_rgba(35,1,78,0.05)]"
                >
                  <dt className="sr-only">{label}</dt>
                  <dd>
                    <span
                      className={`${heading} block text-[30px] leading-none font-bold text-[#561C96]`}
                    >
                      {String(count).padStart(2, '0')}
                    </span>
                    <span className="mt-2 block text-[13px] leading-snug text-[#54595F]">
                      {label}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/formations"
                className={`${heading} inline-flex items-center gap-2 rounded-full bg-[#561C96] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_12px_28px_rgba(86,28,150,0.3)] transition hover:bg-[#670CD7]`}
              >
                {h.formationsAll} <ArrowRight className="size-4" />
              </Link>
              <OutlineButton href="/admission">{h.apply}</OutlineButton>
            </div>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2">
            {formations.map((f, i) => {
              const fee = monthlyFee(f.fees);
              return (
                <li key={f.slug} data-reveal style={delay(i * 110)}>
                  <Link
                    href={`/${f.slug}`}
                    className="group flex h-full flex-col rounded-[22px] border border-[#ECE4F7] bg-white p-3 shadow-[0_10px_30px_rgba(35,1,78,0.06)] transition duration-300 hover:-translate-y-1.5 hover:border-[#CDB4F0] hover:shadow-[0_24px_50px_rgba(35,1,78,0.14)]"
                  >
                    <div className="relative overflow-hidden rounded-2xl">
                      <img
                        src={FORMATION_PHOTOS[f.slug] ?? img(f.card)}
                        alt=""
                        loading="lazy"
                        className="aspect-[16/9] w-full object-cover transition duration-700 group-hover:scale-105"
                      />
                      <span className="absolute top-3 left-3 rounded-full bg-white/95 px-3 py-1 text-[12px] font-bold tracking-wide text-[#561C96] shadow">
                        {f.code.replace(/\s+/g, '')}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col px-2 pt-5 pb-2">
                      <p
                        className={`${heading} text-[18px] leading-snug font-semibold text-[#2A0B52]`}
                      >
                        {f.name}
                      </p>
                      {f.option && (
                        <p className="mt-1 text-[14px] font-medium text-[#18862F]">{f.option}</p>
                      )}
                      <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#F1EBFA] pt-4">
                        {fee ? (
                          <span className="text-[13px] text-[#54595F]">
                            <b className="text-[15px] font-semibold text-[#561C96]">{fee}</b>{' '}
                            {t.fee.perMonth}
                          </span>
                        ) : (
                          <span className="text-[13px] font-semibold text-[#561C96]">
                            {h.discoverOne}
                          </span>
                        )}
                        <span
                          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#F1E8FD] text-[#561C96] transition duration-300 group-hover:bg-[#561C96] group-hover:text-white"
                          aria-hidden
                        >
                          <ArrowUpRight className="size-5 transition duration-300 group-hover:rotate-45" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ─── Recherche & innovation ─── */}
      <section className="relative isolate overflow-hidden bg-[#1E0B3D] py-24 text-white">
        <span
          className="site-blob absolute -top-32 -right-24 -z-10 size-[480px] rounded-full bg-[#670CD7]/45 blur-3xl"
          aria-hidden
        />
        <span
          className="site-blob-late absolute -bottom-40 -left-24 -z-10 size-[420px] rounded-full bg-[#22A33A]/30 blur-3xl"
          aria-hidden
        />
        <span className="site-crosses absolute inset-0 -z-10 opacity-40" aria-hidden />
        <div className={`${wrap} grid items-center gap-14 lg:grid-cols-[0.9fr_1.4fr]`}>
          <div data-reveal="left">
            <p
              className={`${heading} flex items-center gap-3 text-[13px] font-semibold tracking-[3px] text-[#7BEA72] uppercase`}
            >
              <span className="h-[3px] w-8 rounded-full bg-[#22A33A]" aria-hidden />
              {h.researchEyebrow}
            </p>
            <h2 className={`${heading} mt-5 text-[34px] leading-[1.15] font-bold md:text-[46px]`}>
              {h.researchTitle}
            </h2>
            <p className="mt-5 max-w-md text-[16px] leading-7 text-white/75">{h.researchText}</p>
            <ul className="mt-8 space-y-3">
              {RESEARCH.map((r, i) => {
                const Icon = RESEARCH_ICONS[i] ?? Lightbulb;
                return (
                  <li key={r.tag} className="flex items-center gap-3 text-[15px] text-white/90">
                    <span className="grid size-9 place-items-center rounded-xl bg-white/10 text-[#7BEA72]">
                      <Icon className="size-[18px]" />
                    </span>
                    <b className="font-semibold text-white">{r.tag}</b>
                    <span className="text-white/60">·</span>
                    {r.short}
                  </li>
                );
              })}
            </ul>
            <Link
              href="/politique-de-recherche"
              className={`${heading} mt-10 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22A33A] to-[#670CD7] px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_14px_34px_rgba(103,12,215,0.45)] transition hover:brightness-110`}
            >
              {h.researchMore} <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3">
            {RESEARCH.map((r, i) => (
              <li
                key={r.tag}
                data-reveal
                style={delay(i * 140)}
                className={`group relative overflow-hidden rounded-[24px] ring-1 ring-white/10 ${
                  i === 1 ? 'sm:translate-y-10' : ''
                } ${i === 2 ? 'max-sm:col-span-2' : ''}`}
              >
                <img
                  src={r.image}
                  alt=""
                  loading="lazy"
                  className="aspect-[3/4] w-full object-cover transition duration-700 group-hover:scale-110 max-sm:aspect-[4/3]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1E0B3D] via-[#1E0B3D]/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5">
                  <span className="rounded-full bg-[#22A33A] px-3 py-1 text-[11.5px] font-semibold tracking-wide uppercase">
                    {r.tag}
                  </span>
                  <p className={`${heading} mt-3 text-[16px] leading-snug font-semibold`}>
                    {r.label}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Vie de campus ─── */}
      <section className={`${wrap} py-16`}>
        <SectionHead
          title={h.lifeTitle}
          intro={h.lifeIntro}
          link={{ href: '/campus#vie-etudiante', label: h.lifeMore }}
        />
        <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {life.map((l, i) => {
            const Icon = LIFE_ICONS[l.label] ?? BookOpen;
            return (
              <li key={l.label} data-reveal="zoom" style={delay(i * 90)}>
                <Link
                  href="/campus#vie-etudiante"
                  className="site-glow group block rounded-2xl bg-white shadow-[0_10px_26px_rgba(35,1,78,0.08)] transition duration-300 hover:-translate-y-2 hover:shadow-[0_22px_44px_rgba(35,1,78,0.16)]"
                >
                  <div className="relative overflow-hidden rounded-t-2xl">
                    <img
                      src={l.image}
                      alt=""
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:scale-110"
                    />
                    <span
                      className="absolute inset-0 bg-gradient-to-t from-[#561C96]/50 to-transparent opacity-0 transition duration-500 group-hover:opacity-100"
                      aria-hidden
                    />
                  </div>
                  <p
                    className={`${heading} flex items-center gap-2.5 px-4 py-3.5 text-[14px] font-semibold text-[#561C96]`}
                  >
                    <Icon className="size-5 shrink-0" />
                    {h.life[l.label] ?? l.label}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ─── Actualités ─── */}
      {news.length > 0 && (
        <section className={`${wrap} pb-16`}>
          <SectionHead
            title={h.newsTitle}
            intro={h.newsIntro}
            link={{ href: '/actualites', label: h.newsAll }}
          />
          <ul className="mt-8 grid gap-5 lg:grid-cols-3">
            {news.map((a, i) => (
              <li key={a.slug} data-reveal style={delay(i * 120)}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className="site-glow group grid h-full grid-cols-[130px_1fr] gap-4 rounded-2xl bg-white p-3 shadow-[0_10px_26px_rgba(35,1,78,0.08)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(35,1,78,0.15)]"
                >
                  <span className="overflow-hidden rounded-xl">
                    <img
                      src={img(a.cover)}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full object-cover transition duration-700 group-hover:scale-110"
                    />
                  </span>
                  <div className="flex flex-col py-1 pr-1">
                    <p className="flex items-center gap-1.5 text-[12px] text-[#18862F]">
                      <CalendarDays className="size-4" /> {articleDate(a.date)}
                    </p>
                    <p
                      className={`${heading} mt-2 line-clamp-3 text-[15px] leading-snug font-semibold text-[#561C96]`}
                    >
                      {a.title}
                    </p>
                    <span className="mt-auto grid size-8 place-items-center self-end rounded-full border border-[#22A33A] text-[#18862F] transition group-hover:bg-[#22A33A] group-hover:text-white">
                      <ArrowRight className="size-4" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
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

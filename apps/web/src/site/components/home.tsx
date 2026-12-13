/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  Activity,
  ArrowRight,
  Award,
  CalendarDays,
  FlaskConical,
  Globe2,
  GraduationCap,
  HandHeart,
  Medal,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { ARTICLES } from '../content/articles';
import { FORMATIONS } from '../content/formations';
import { COUNTERS, FORMATION_PHOTOS, SITE, SLIDES, img, photo } from '../content/site';
import { getDict } from '../i18n/server';
import { CountUp } from './effects';
import { HeroSlider } from './hero-slider';
import { HomeFormations } from './home-formations';
import { articleDate } from './format';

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
  const youtube = SITE.social.find((s) => s.icon === 'youtube')?.href ?? '/actualites';

  return (
    <>
      {/* ─── Hero : accroche, vague verte et diaporama ─── */}
      <HeroSlider
        videoHref={youtube}
        slides={SLIDES.map((sl) => ({
          ...sl,
          title: h.slides[sl.title] ?? sl.title,
          subtitle: h.slides[sl.subtitle] ?? sl.subtitle,
        }))}
      />

      {/* ─── Nos atouts : quatre cartes qui chevauchent le hero ─── */}
      <section className={`${wrap} relative z-10 -mt-10`}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STRENGTH_ICONS.map((Icon, i) => {
            const [title, text] = h.strengths[i] ?? ['', ''];
            return (
              <li
                key={title}
                data-reveal
                style={delay(i * 90)}
                className="group flex gap-4 rounded-2xl bg-white p-5 shadow-[0_16px_40px_rgba(35,1,78,0.1)] ring-1 ring-[#EFE8F8] transition duration-300 hover:-translate-y-1 hover:shadow-[0_22px_48px_rgba(35,1,78,0.16)]"
              >
                <Icon
                  className={`size-10 shrink-0 stroke-[1.5] transition duration-300 group-hover:scale-110 ${
                    i % 2 ? 'text-[#561C96]' : 'text-[#18862F]'
                  }`}
                />
                <div>
                  <p className={`${heading} text-[16px] font-bold text-[#561C96]`}>{title}</p>
                  <p className="mt-1.5 text-[13.5px] leading-snug text-[#54595F]">{text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ─── Nos formations : onglets et cartes ─── */}
      <section className={`${wrap} pt-20 pb-8`}>
        <SectionHead
          title={h.formationsTitle}
          link={{ href: '/formations', label: h.formationsAll }}
        />
        <div className="mt-8">
          <HomeFormations
            items={FORMATIONS.map((f) => ({
              slug: f.slug,
              name: f.name,
              option: f.option,
              image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
              professional: f.kind !== 'universitaire',
            }))}
          />
        </div>
      </section>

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

      {/* ─── L'IUP-Santé en chiffres ─── */}
      {figures.length > 0 && (
        <section className={`${wrap} pb-16`}>
          <div
            data-reveal
            className="relative isolate flex flex-col gap-6 overflow-hidden rounded-[28px] bg-gradient-to-r from-[#3B0F73] via-[#5A14A8] to-[#7A22C9] px-8 py-8 text-white shadow-[0_24px_50px_rgba(86,28,150,0.3)] lg:flex-row lg:items-center lg:px-12"
          >
            <span className="site-crosses absolute inset-0 -z-10 opacity-40" aria-hidden />
            <h2 className={`${heading} shrink-0 text-[26px] leading-tight font-bold lg:pr-4`}>
              {h.figuresBand[0]}
              <br />
              {h.figuresBand[1]}
            </h2>
            <dl className="grid flex-1 grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
              {figures.map((c) => {
                const Icon = FIGURE_ICONS[c.label] ?? Activity;
                return (
                  <div
                    key={c.label}
                    className="flex flex-col items-center text-center lg:border-l lg:border-white/20"
                  >
                    <Icon className="size-7 stroke-[1.5] text-white/90" />
                    <dd className={`${heading} mt-2 text-[28px] leading-none font-bold`}>
                      <CountUp value={c.value} />
                    </dd>
                    <dt className="mt-1.5 text-[13.5px] text-white/85">
                      {h.figures[c.label] ?? c.label.toLowerCase()}
                    </dt>
                  </div>
                );
              })}
            </dl>
          </div>
        </section>
      )}

      {/* ─── Actualités et événements ─── */}
      {news.length > 0 && (
        <section className={`${wrap} grid gap-8 pb-20 lg:grid-cols-[250px_1fr]`}>
          <div data-reveal="left">
            <span className="block h-[4px] w-10 rounded-full bg-[#22A33A]" aria-hidden />
            <h2
              className={`${heading} mt-4 text-[28px] leading-tight font-bold whitespace-nowrap text-[#561C96]`}
            >
              {h.newsBand[0]}
              <br />
              {h.newsBand[1]}
            </h2>
            <div className="mt-6">
              <OutlineButton href="/actualites">
                <span className="whitespace-nowrap">{h.newsAllShort}</span>{' '}
                <ArrowRight className="size-4" />
              </OutlineButton>
            </div>
          </div>
          <ul className="grid gap-6 md:grid-cols-3">
            {news.map((a, i) => (
              <li key={a.slug} data-reveal style={delay(i * 110)}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_12px_32px_rgba(35,1,78,0.09)] ring-1 ring-[#EEE6F8] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_48px_rgba(35,1,78,0.16)]"
                >
                  <div className="overflow-hidden">
                    <img
                      src={img(a.cover)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/10] w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col px-5 py-5">
                    <p
                      className={`${heading} line-clamp-3 text-[16px] leading-snug font-bold text-[#561C96]`}
                    >
                      {a.title}
                    </p>
                    <p className="mt-auto flex items-center gap-2 pt-4 text-[13.5px] text-[#54595F]">
                      <CalendarDays className="size-4 text-[#561C96]" /> {articleDate(a.date)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ─── Admissions ouvertes ─── */}
      <section className="relative isolate overflow-hidden bg-gradient-to-r from-[#3B0F73] via-[#5A14A8] to-[#7A22C9] text-white">
        <div className="relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-[36%]">
          <img
            src={photo('campus-etudiantes')}
            alt=""
            loading="lazy"
            className="h-56 w-full object-cover lg:h-full"
          />
        </div>
        <svg
          className="pointer-events-none absolute inset-y-0 right-[36%] hidden h-full w-[160px] translate-x-[120px] lg:block"
          viewBox="0 0 160 300"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path d="M0 0 H120 C90 110 70 210 30 300 H0 Z" fill="#6A1BB8" />
          <path d="M120 0 H160 C130 110 108 210 64 300 H30 C70 210 90 110 120 0 Z" fill="#5DBE2F" />
        </svg>
        <div className={`${wrap} relative py-12 lg:py-16`}>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center lg:max-w-[64%]">
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-[#561C96] shadow-lg">
              <GraduationCap className="size-8" />
            </span>
            <div className="flex-1">
              <h2
                className={`${heading} text-[30px] leading-tight font-bold md:text-[36px] lg:whitespace-nowrap`}
              >
                {h.admissionsTitle}
              </h2>
              <p className="mt-2 max-w-md text-[16px] leading-7 text-white/90">
                {h.admissionsText}
              </p>
            </div>
            <Link
              href="/admission"
              className={`${heading} group inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-3.5 text-[15px] font-semibold text-[#561C96] shadow-[0_12px_28px_rgba(0,0,0,0.2)] transition hover:-translate-y-0.5 hover:bg-[#F4EEFD]`}
            >
              {h.admissionsButton}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </Link>
          </div>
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

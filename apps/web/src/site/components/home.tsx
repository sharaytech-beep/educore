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
import type { CSSProperties, ReactNode } from 'react';
import { ARTICLES } from '../content/articles';
import { FORMATIONS } from '../content/formations';
import { COUNTERS, FORMATION_PHOTOS, SITE, SLIDES, img, photo } from '../content/site';
import { getDict } from '../i18n/server';
import { CountUp } from './effects';
import { AdmissionsBanner } from './admissions-banner';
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
              code: f.code,
              duration: f.info.find((i) => i.label === 'Durée')?.value,
              name: f.name,
              option: f.option,
              image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
              professional: f.kind !== 'universitaire',
            }))}
          />
        </div>
      </section>

      {/* ─── À propos : photo du bâtiment, texte, points forts ─── */}
      <section className="py-20">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 xl:max-w-none xl:grid-cols-[calc(max(0px,(100vw-1200px)/2)+400px)_minmax(0,1fr)_290px] xl:gap-12 xl:pr-[max(20px,calc((100vw-1200px)/2))]">
          <div data-reveal="left" className="px-5 xl:px-0">
            <img
              src={photo('institut-facade')}
              alt="Bâtiment de l’IUP-Santé"
              loading="lazy"
              className="aspect-[4/3] w-full rounded-2xl object-cover shadow-[0_18px_40px_rgba(35,1,78,0.12)] xl:rounded-l-none xl:rounded-r-[28px]"
            />
          </div>
          <div data-reveal className="px-5 xl:px-0">
            <p
              className={`${heading} flex items-center gap-3 text-[17px] font-bold text-[#561C96]`}
            >
              <span className="h-[4px] w-10 rounded-full bg-[#36A900]" aria-hidden />
              {h.aboutEyebrow}
            </p>
            <h2
              className={`${heading} mt-4 text-[28px] leading-tight font-bold text-[#561C96] md:text-[32px]`}
            >
              {h.aboutTitle1} {h.aboutTitle2}
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#24202A]">{h.aboutText}</p>
            <Link
              href="/institut"
              className={`${heading} group mt-7 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22A33A] to-[#36A900] px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_12px_26px_rgba(34,163,58,0.35)] transition hover:-translate-y-0.5`}
            >
              {t.formations.more}{' '}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </Link>
          </div>
          <ul
            data-reveal="right"
            className="mx-5 divide-y divide-[#F1ECF7] rounded-2xl bg-white px-6 py-2 shadow-[0_16px_40px_rgba(35,1,78,0.09)] ring-1 ring-[#EFE8F8] xl:mx-0"
          >
            {ABOUT_ICONS.map((Icon, i) => (
              <li key={i} className="flex items-center gap-4 py-4">
                <Icon className="size-7 shrink-0 stroke-[1.5] text-[#22A33A]" />
                <span className="text-[14.5px] font-medium text-[#24202A]">{h.aboutPoints[i]}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── L'IUP-Santé en chiffres : bande claire ─── */}
      {figures.length > 0 && (
        <section className={`${wrap} pb-20`}>
          <div
            data-reveal
            className="flex flex-col gap-6 rounded-[24px] bg-[#F6F7F8] px-8 py-8 ring-1 ring-[#ECEEF2] lg:flex-row lg:items-center lg:px-12"
          >
            <h2
              className={`${heading} shrink-0 text-[26px] leading-tight font-bold text-[#561C96] lg:pr-6`}
            >
              {h.figuresBand[0]}
              <br />
              <span className="text-[#22A33A]">{h.figuresBand[1]}</span>
            </h2>
            <dl className="grid flex-1 grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
              {figures.map((c) => {
                const Icon = FIGURE_ICONS[c.label] ?? Activity;
                return (
                  <div
                    key={c.label}
                    className="flex flex-col items-center text-center lg:border-l lg:border-[#DFE3EA]"
                  >
                    <Icon className="size-7 stroke-[1.5] text-[#22A33A]" />
                    <dd
                      className={`${heading} mt-2 text-[28px] leading-none font-bold text-[#561C96]`}
                    >
                      <CountUp value={c.value} />
                    </dd>
                    <dt className="mt-1.5 text-[13.5px] text-[#64748B]">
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

      {/* ─── Admissions (ouvertes seulement si une campagne l'est dans EDUCORE) ─── */}
      <AdmissionsBanner image={photo('campus-etudiantes')} />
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

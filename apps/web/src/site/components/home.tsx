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

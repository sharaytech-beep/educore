/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  FileText,
  FlaskConical,
  Globe2,
  GraduationCap,
  HandHeart,
  HeartPulse,
  Lightbulb,
  MapPin,
  Medal,
  Music,
  ShieldPlus,
  Trophy,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ARTICLES } from '../content/articles';
import { FORMATIONS } from '../content/formations';
import { CAMPUS_LIFE, COUNTERS, FORMATION_PHOTOS, RESEARCH, img, photo } from '../content/site';
import { articleDate } from './format';

const wrap = 'mx-auto max-w-[1200px] px-5';
const heading = 'font-[family-name:var(--font-poppins)]';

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
      className={`grid size-11 shrink-0 place-items-center rounded-xl ${
        light ? 'bg-white/15 text-white' : 'bg-[#F1E8FD] text-[#561C96]'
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

export function HomePage() {
  const formations = FORMATIONS.filter((f) => f.kind === 'universitaire').slice(0, 4);
  const life = [
    { label: 'Vie étudiante', image: photo('campus-cours') },
    ...CAMPUS_LIFE.map((c) => ({ label: c.label, image: c.image })),
  ];
  const news = ARTICLES.slice(0, 3);

  return (
    <>
      {/* ─── Accueil ─── */}
      <section className="relative overflow-hidden bg-gradient-to-r from-[#F7F2FE] via-[#FBF8FF] to-white">
        <div className={`${wrap} grid items-center gap-10 py-12 lg:grid-cols-[1fr_1.05fr] lg:py-0`}>
          <div className="lg:py-16">
            <p
              className={`${heading} text-[12px] font-semibold tracking-[4px] text-[#2A0B52] uppercase`}
            >
              Formation • Recherche • Innovation
            </p>
            <h1
              className={`${heading} mt-5 text-[38px] leading-[1.1] font-extrabold md:text-[52px]`}
            >
              <span className="text-[#561C96]">Venez vite travailler</span>
              <br />
              <span className="relative inline-block text-[#22A33A]">
                pour la santé !
                <svg
                  viewBox="0 0 300 14"
                  className="absolute -bottom-3 left-0 h-3 w-[70%] text-[#22A33A]"
                  aria-hidden
                  preserveAspectRatio="none"
                >
                  <path
                    d="M2 10 C 80 2, 200 2, 298 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-8 max-w-[480px] text-[17px] leading-7 text-[#333]">
              Une formation universitaire de qualité, adossée à la recherche et à l’innovation, pour
              répondre aux défis de santé en Afrique de l’Ouest.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/formations"
                className={`${heading} inline-flex items-center gap-2 rounded-lg bg-[#561C96] px-6 py-3.5 text-[14px] font-semibold text-white shadow-[0_8px_20px_rgba(86,28,150,0.3)] transition hover:bg-[#2A0B52]`}
              >
                <GraduationCap className="size-5" /> Découvrir nos formations
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/admission"
                className={`${heading} inline-flex items-center gap-2 rounded-lg border-2 border-[#22A33A] bg-white px-6 py-3 text-[14px] font-semibold text-[#18862F] transition hover:bg-[#22A33A] hover:text-white`}
              >
                <FileText className="size-5" /> Demande d’admission
              </Link>
            </div>
          </div>
          <div className="relative -mx-5 h-[340px] sm:h-[420px] lg:mr-[calc(-1*max(20px,(100vw-1200px)/2+20px))] lg:ml-0 lg:h-[540px]">
            <img
              src={photo('hero-travaux-pratiques')}
              alt="Étudiantes de l’IUP-Santé en travaux pratiques de soins"
              fetchPriority="high"
              className="absolute inset-0 size-full object-cover lg:[mask-image:linear-gradient(90deg,transparent_0%,black_22%)]"
            />
            {/* Bandes courbes vert et violet du bord droit (identité IUP). */}
            <svg
              viewBox="0 0 200 600"
              preserveAspectRatio="none"
              className="absolute top-0 right-0 h-full w-[120px] max-lg:hidden"
              aria-hidden
            >
              <path d="M200 0 L130 0 C 170 180, 175 380, 95 600 L200 600 Z" fill="#22A33A" />
              <path d="M200 120 C 205 330, 175 470, 120 600 L200 600 Z" fill="#561C96" />
            </svg>
            <div className="absolute right-6 bottom-6 flex items-center gap-3 rounded-2xl bg-white px-5 py-3.5 shadow-[0_12px_30px_rgba(35,1,78,0.18)] lg:right-[calc(max(20px,(100vw-1200px)/2+20px)+96px)]">
              <MapPin className="size-7 fill-[#22A33A] text-white" />
              <div className={heading}>
                <p className="text-[14px] font-semibold text-[#561C96]">Nos campus</p>
                <p className="text-[16px] font-bold text-[#18862F]">
                  Dakar <span className="mx-1.5 font-normal text-[#ccc]">|</span> Thiès
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Présentation ─── */}
      <section className={`${wrap} grid items-center gap-14 py-20 lg:grid-cols-[0.95fr_1.05fr]`}>
        <div className="relative pt-4 pl-4">
          <span className="absolute top-0 left-0 h-24 w-24 rounded-xl bg-[#561C96]" aria-hidden />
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
          <div className="absolute -bottom-8 left-0 flex items-center gap-3 rounded-2xl bg-[#561C96] px-6 py-4 text-white shadow-[0_14px_30px_rgba(86,28,150,0.35)]">
            <Award className="size-9 text-[#7BEA72]" />
            <div className={heading}>
              <p className="text-[14px]">Plus de</p>
              <p className="text-[28px] leading-none font-bold">10 ans</p>
              <p className="text-[14px]">d’expérience</p>
            </div>
          </div>
        </div>
        <div>
          <p
            className={`${heading} flex items-center gap-3 text-[13px] font-semibold tracking-[3px] text-[#18862F] uppercase`}
          >
            <span className="h-[3px] w-8 rounded-full bg-[#22A33A]" aria-hidden />
            Présentation de l’IUP-Santé
          </p>
          <h2
            className={`${heading} mt-4 text-[30px] leading-tight font-bold text-[#561C96] md:text-[36px]`}
          >
            Un institut de référence pour la formation en santé{' '}
            <span className="text-[#22A33A]">en Afrique de l’Ouest</span>
          </h2>
          <p className="mt-5 text-[16px] leading-7 text-[#333]">
            L’IUP-Santé est un établissement d’enseignement supérieur dédié à la formation, à la
            recherche et à l’innovation dans le domaine de la santé. Il forme des professionnels
            compétents, responsables et engagés pour des systèmes de santé plus performants.
          </p>
          <ul className="mt-7 grid grid-cols-2 gap-5 sm:grid-cols-4">
            {FEATURES.map(([icon, label]) => (
              <li key={label} className="flex items-center gap-3">
                <IconTile icon={icon} />
                <span className="text-[14px] leading-snug text-[#2A0B52]">{label}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <OutlineButton href="/institut">
              En savoir plus sur l’Institut <ArrowRight className="size-4" />
            </OutlineButton>
          </div>
        </div>
      </section>

      {/* ─── Formations ─── */}
      <section className="bg-[#F7F2FE] py-16">
        <div className={wrap}>
          <SectionHead
            title="Nos formations"
            intro="Des parcours professionnalisants, adaptés aux besoins du système de santé."
            link={{ href: '/formations', label: 'Voir toutes les formations' }}
          />
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {formations.map((f) => (
              <li
                key={f.slug}
                className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_10px_30px_rgba(35,1,78,0.08)] transition hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(35,1,78,0.14)]"
              >
                <div className="overflow-hidden">
                  <img
                    src={FORMATION_PHOTOS[f.slug] ?? img(f.card)}
                    alt={f.name}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={`${heading} text-[16px] leading-snug font-semibold text-[#561C96]`}
                    >
                      {f.name}
                      {f.option && <span className="block text-[14px]">{f.option}</span>}
                    </p>
                    <span className="shrink-0 rounded-full bg-[#E6F9E4] px-2.5 py-1 text-[12px] font-bold text-[#18862F]">
                      {f.code.replace(/\s+/g, '')}
                    </span>
                  </div>
                  <Link
                    href={`/${f.slug}`}
                    className={`${heading} mt-auto inline-flex items-center gap-2 pt-5 text-[14px] font-semibold text-[#18862F] hover:text-[#561C96]`}
                  >
                    Découvrir la formation <ArrowRight className="size-4" />
                  </Link>
                </div>
                <span className="h-1 bg-gradient-to-r from-[#561C96] to-[#22A33A]" aria-hidden />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Recherche & innovation ─── */}
      <section className="relative overflow-hidden bg-gradient-to-r from-[#FBF8FF] to-[#F1E8FD]">
        <div className="grid items-stretch lg:grid-cols-[0.7fr_1.3fr]">
          <div className="relative min-h-[220px]">
            <img
              src={photo('formation-biologie')}
              alt="Étudiante au microscope au laboratoire"
              loading="lazy"
              className="absolute inset-0 size-full object-cover lg:[clip-path:polygon(0_0,100%_0,82%_100%,0_100%)]"
            />
            <span
              className="absolute inset-y-0 right-[6%] w-6 bg-[#22A33A] [clip-path:polygon(60%_0,100%_0,40%_100%,0_100%)] max-lg:hidden"
              aria-hidden
            />
          </div>
          <div className="grid items-center gap-8 px-5 py-12 lg:grid-cols-[1.1fr_1fr] lg:pr-[max(20px,calc((100vw-1200px)/2+20px))]">
            <div>
              <p
                className={`${heading} text-[12px] font-semibold tracking-[3px] text-[#2A0B52] uppercase`}
              >
                Recherche & innovation
              </p>
              <h2 className={`${heading} mt-3 text-[26px] leading-tight font-bold text-[#561C96]`}>
                Produire des connaissances pour une meilleure santé
              </h2>
              <p className="mt-3 text-[15px] leading-6 text-[#333]">
                L’IUP-Santé développe des activités de recherche et d’innovation au service des
                priorités de santé en Afrique.
              </p>
            </div>
            <div className="lg:border-l lg:border-[#DCCBF7] lg:pl-8">
              <ul className="grid grid-cols-3 gap-4">
                {RESEARCH.map((r, i) => {
                  const Icon = RESEARCH_ICONS[i] ?? Lightbulb;
                  return (
                    <li key={r.tag} className="flex items-start gap-2">
                      <Icon className="size-6 shrink-0 text-[#561C96]" />
                      <span className="text-[12.5px] leading-snug text-[#2A0B52]">
                        <b className="block font-semibold">{r.tag}</b>
                        {r.short}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-6">
                <OutlineButton href="/politique-de-recherche">
                  Découvrir nos projets <ArrowRight className="size-4" />
                </OutlineButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Vie de campus ─── */}
      <section className={`${wrap} py-16`}>
        <SectionHead
          title="Vie de campus"
          intro="Un cadre d’études dynamique et épanouissant."
          link={{ href: '/campus#vie-etudiante', label: 'Découvrir la vie étudiante' }}
        />
        <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {life.map((l) => {
            const Icon = LIFE_ICONS[l.label] ?? BookOpen;
            return (
              <li key={l.label}>
                <Link
                  href="/campus#vie-etudiante"
                  className="group block overflow-hidden rounded-2xl bg-white shadow-[0_10px_26px_rgba(35,1,78,0.08)] transition hover:-translate-y-1"
                >
                  <div className="overflow-hidden">
                    <img
                      src={l.image}
                      alt=""
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <p
                    className={`${heading} flex items-center gap-2.5 px-4 py-3.5 text-[14px] font-semibold text-[#561C96]`}
                  >
                    <Icon className="size-5 shrink-0" />
                    {l.label}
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
            title="Actualités"
            intro="Suivez les temps forts, les innovations et les initiatives de l’IUP-Santé."
            link={{ href: '/actualites', label: 'Voir toutes les actualités' }}
          />
          <ul className="mt-8 grid gap-5 lg:grid-cols-3">
            {news.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className="group grid h-full grid-cols-[130px_1fr] gap-4 rounded-2xl bg-white p-3 shadow-[0_10px_26px_rgba(35,1,78,0.08)] transition hover:shadow-[0_16px_36px_rgba(35,1,78,0.14)]"
                >
                  <img
                    src={img(a.cover)}
                    alt=""
                    loading="lazy"
                    className="aspect-square w-full rounded-xl object-cover"
                  />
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

      <KeyFigures />
    </>
  );
}

/** Chiffres clés publiés par l'institut (accueil, Qui sommes-nous, Mission – Vision – Valeurs) ; rien d'inventé. */
export function KeyFigures() {
  const figures = COUNTERS.filter((c) => c.value && !/^0+%?$/.test(c.value));
  if (figures.length === 0) return null;
  return (
    <section className="bg-gradient-to-r from-[#4A1585] via-[#561C96] to-[#3B0F73] text-white">
      <div className={`${wrap} flex flex-col gap-6 py-8 lg:flex-row lg:items-center`}>
        <h2
          className={`${heading} shrink-0 text-[26px] font-bold lg:border-r lg:border-white/25 lg:pr-10`}
        >
          Nos chiffres clés
        </h2>
        <dl className="grid flex-1 grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {figures.map((c) => {
            const Icon = FIGURE_ICONS[c.label] ?? Activity;
            return (
              <div key={c.label} className="flex items-center gap-3">
                <Icon className="size-8 shrink-0 text-[#7BEA72]" />
                <div>
                  <dd className={`${heading} text-[24px] leading-none font-bold`}>{c.value}</dd>
                  <dt className="mt-1 text-[13px] text-white/80">{c.label.toLowerCase()}</dt>
                </div>
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}

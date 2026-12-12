/* eslint-disable @next/next/no-img-element -- photos du site servies telles quelles depuis public */
import {
  ArrowRight,
  BookOpenCheck,
  FlaskConical,
  GraduationCap,
  HeartHandshake,
  MapPin,
  Microscope,
  Phone,
  Stethoscope,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { ARTICLES } from '../content/articles';
import { FORMATIONS } from '../content/formations';
import {
  COUNTERS,
  FORMATION_PHOTOS,
  GALLERY,
  RESEARCH,
  SITE,
  SLIDES,
  STEPS,
  img,
  photo,
} from '../content/site';
import type { Formation } from '../content/types';
import { Eyebrow } from './chrome';
import { articleDate } from './format';
import { CampusGallery, FormationsExplorer, type HomeFormation } from './home-interactive';

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function toHome(f: Formation): HomeFormation {
  const first = f.presentation.find((b) => b.t === 'p');
  const level = f.kind === 'professionnel' ? 'Formation professionnelle' : f.name.split(' ')[0]!;
  return {
    slug: f.slug,
    code: f.code.replace(/\s+/g, ''),
    title: `${f.name}${f.option ? ` – ${f.option}` : ''}`,
    level,
    years: f.years,
    summary: first && first.t === 'p' ? plain(first.html) : '',
    image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
  };
}

function SectionTitle({
  eyebrow,
  title,
  intro,
  light,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
  light?: boolean;
}) {
  return (
    <div className="max-w-2xl">
      <Eyebrow light={light}>{eyebrow}</Eyebrow>
      <h2
        className={`mt-3 font-[family-name:var(--font-poppins)] text-[30px] leading-[1.15] font-semibold md:text-[40px] ${
          light ? 'text-white' : 'text-[#1E0B3D]'
        }`}
      >
        {title}
      </h2>
      {intro && (
        <p className={`mt-4 text-[17px] leading-7 ${light ? 'text-white/80' : 'text-[#5B5570]'}`}>
          {intro}
        </p>
      )}
    </div>
  );
}

const STRENGTHS = [
  {
    icon: BookOpenCheck,
    title: 'Formations habilitées',
    text: 'Diplômes du système LMD habilités par le MESRI et formations professionnelles agréées par le Ministère de la Formation Professionnelle.',
  },
  {
    icon: Stethoscope,
    title: 'Une approche pratique',
    text: 'Travaux pratiques en salles de simulation, sur mannequins et en laboratoire.',
  },
  {
    icon: UsersRound,
    title: 'Un encadrement de proximité',
    text: 'Des enseignants et des professionnels de santé qui accompagnent chaque étudiant tout au long de son parcours.',
  },
  {
    icon: GraduationCap,
    title: 'Orientée vers le métier',
    text: 'Des programmes en adéquation avec les besoins du système de santé et conformes aux standards nationaux et internationaux.',
  },
  {
    icon: Microscope,
    title: 'Recherche et innovation',
    text: 'Une recherche scientifique de qualité, éthique et utile, ouverte aux étudiants et aux enseignants.',
  },
  {
    icon: HeartHandshake,
    title: 'Un environnement inclusif',
    text: 'Ouvert à tous les candidats remplissant les conditions requises, sans distinction d’origine ni de nationalité.',
  },
];

export function HomePage() {
  const universitaire = FORMATIONS.filter((f) => f.kind === 'universitaire').map(toHome);
  const professionnel = FORMATIONS.filter((f) => f.kind === 'professionnel').map(toHome);
  const rentree = SLIDES[0];
  const news = ARTICLES.slice(0, 3);

  return (
    <>
      {/* ─── Hero ─── */}
      <section className="relative isolate overflow-hidden bg-[#1E0B3D]">
        <img
          src={photo('hero-travaux-pratiques')}
          alt="Étudiantes de l’IUP-Santé en travaux pratiques de soins"
          fetchPriority="high"
          className="absolute inset-0 -z-10 size-full object-cover object-[70%_center]"
        />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(30,11,61,0.94)_0%,rgba(30,11,61,0.82)_38%,rgba(30,11,61,0.25)_75%,rgba(30,11,61,0.1)_100%)] max-md:bg-[linear-gradient(180deg,rgba(30,11,61,0.55)_0%,rgba(30,11,61,0.92)_70%)]" />
        <div className="mx-auto flex min-h-[620px] max-w-[1240px] flex-col justify-end px-5 pt-40 pb-14 md:min-h-[680px] md:justify-center md:py-24">
          <p className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-[13px] font-medium text-white ring-1 ring-white/20 backdrop-blur">
            <MapPin className="size-4 text-[#3EDB34]" /> Campus de Dakar et de Thiès
          </p>
          <h1 className="mt-6 max-w-[680px] font-[family-name:var(--font-poppins)] text-[36px] leading-[1.1] font-semibold text-white sm:text-[48px] lg:text-[58px]">
            Formons aujourd’hui les professionnels de santé de demain.
          </h1>
          <p className="mt-6 max-w-[560px] text-[17px] leading-7 text-white/85 md:text-[19px] md:leading-8">
            À l’IUP-Santé, développez vos compétences, construisez votre avenir professionnel et
            participez à l’amélioration des systèmes de santé.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/formations"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-4 text-[15px] font-semibold text-[#1E0B3D] transition hover:bg-[#F4EEFD]"
            >
              Découvrir nos formations <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/admission"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#0ABA00] px-7 py-4 text-[15px] font-semibold text-white transition hover:bg-[#089A00]"
            >
              Déposer une candidature
            </Link>
          </div>
          {rentree && (
            <Link
              href={rentree.href}
              className="mt-12 flex w-fit items-center gap-4 rounded-2xl bg-white/10 px-5 py-4 text-white ring-1 ring-white/15 backdrop-blur transition hover:bg-white/15"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-[#670CD7]">
                <GraduationCap className="size-5" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold">{rentree.title}</span>
                <span className="block text-[14px] text-white/75">{rentree.subtitle}</span>
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* ─── Institut ─── */}
      <section className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-20 md:py-28 lg:grid-cols-[1.05fr_1fr] lg:gap-20">
        <div className="relative pb-16 lg:pb-20">
          <img
            src={photo('institut-promotion')}
            alt="Une promotion d’étudiantes et d’étudiants de l’IUP-Santé"
            loading="lazy"
            className="aspect-[4/3] w-[86%] rounded-3xl object-cover"
          />
          <img
            src={photo('institut-facade')}
            alt="Façade de l’IUP-Santé"
            loading="lazy"
            className="absolute right-0 bottom-0 aspect-[4/3] w-[52%] rounded-3xl object-cover ring-8 ring-white"
          />
          <div className="absolute top-6 right-[6%] rounded-2xl bg-[#1E0B3D] px-5 py-4 text-white shadow-xl">
            <p className="font-[family-name:var(--font-poppins)] text-[32px] leading-none font-semibold text-[#3EDB34]">
              +10 ans
            </p>
            <p className="mt-1 text-[13px] text-white/80">d’expérience</p>
          </div>
        </div>
        <div>
          <SectionTitle
            eyebrow="L’institut"
            title="Un acteur de référence de la formation en santé en Afrique de l’Ouest"
          />
          <div className="mt-6 space-y-4 text-[16px] leading-7 text-[#4B4563]">
            <p>
              L’Institut Universitaire Professionnel en Santé (IUP-Santé) est un établissement privé
              d’enseignement supérieur qui participe à la mission de service public de formation
              professionnelle, d’enseignement supérieur et de recherche dans le domaine de la santé.
            </p>
            <p>
              Il bénéficie des agréments officiels du Ministère de l’Enseignement Supérieur, de la
              Recherche et de l’Innovation (MESRI) et du Ministère de la Formation Professionnelle,
              et offre un environnement académique moderne, ouvert sur le monde, propice à la
              réussite et à l’innovation.
            </p>
          </div>
          <ul className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              ['Mission', '/mission-vision-valeurs'],
              ['Vision', '/mission-vision-valeurs'],
              ['Valeurs', '/mission-vision-valeurs'],
            ].map(([label, href]) => (
              <li key={label}>
                <Link
                  href={href!}
                  className="flex items-center justify-between rounded-xl bg-[#F4EEFD] px-4 py-3 text-[15px] font-semibold text-[#1E0B3D] transition hover:bg-[#EADFFC]"
                >
                  {label} <ArrowRight className="size-4 text-[#670CD7]" />
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/institut"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#1E0B3D] px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-[#2E1559]"
          >
            Découvrir notre institut <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* ─── Formations ─── */}
      <section className="bg-[#F7F5FB] py-20 md:py-28">
        <div className="mx-auto max-w-[1240px] px-5">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionTitle
              eyebrow="Nos formations"
              title="Des parcours pour chaque métier de la santé"
              intro="Licences, masters et formations professionnelles : des programmes exigeants, tournés vers la pratique."
            />
            <Link
              href="/formations"
              className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#670CD7] hover:gap-3"
            >
              Toutes les formations <ArrowRight className="size-4 transition-all" />
            </Link>
          </div>
          <div className="mt-10">
            <FormationsExplorer universitaire={universitaire} professionnel={professionnel} />
          </div>
        </div>
      </section>

      {/* ─── Pourquoi IUP-Santé ─── */}
      <section className="mx-auto max-w-[1240px] px-5 py-20 md:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div className="lg:sticky lg:top-32 lg:self-start">
            <SectionTitle
              eyebrow="Pourquoi choisir l’IUP-Santé ?"
              title="Apprendre le métier en le pratiquant"
              intro="En devenant étudiant à l’IUP-Santé, vous entrez dans un environnement d’apprentissage rigoureux et actif."
            />
            <img
              src={photo('etudiante-coeur')}
              alt="Étudiante de l’IUP-Santé tenant un stéthoscope en forme de cœur"
              loading="lazy"
              className="mt-10 hidden w-full max-w-[400px] lg:block"
            />
          </div>
          <ul className="grid gap-px overflow-hidden rounded-3xl bg-[#EEE9F6] sm:grid-cols-2">
            {STRENGTHS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="bg-white p-7 md:p-8">
                <span className="grid size-12 place-items-center rounded-2xl bg-[#F4EEFD] text-[#670CD7]">
                  <Icon className="size-6" />
                </span>
                <h3 className="mt-5 font-[family-name:var(--font-poppins)] text-[18px] font-semibold text-[#1E0B3D]">
                  {title}
                </h3>
                <p className="mt-2 text-[15px] leading-6 text-[#5B5570]">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ─── Recherche ─── */}
      <section className="bg-[#1E0B3D] py-20 text-white md:py-28">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionTitle
              light
              eyebrow="Recherche & innovation"
              title="Une recherche scientifique de qualité, éthique et utile"
              intro="L’IUP-Santé s’engage à promouvoir une recherche au service de la santé des populations."
            />
            <ol className="mt-10 divide-y divide-white/10 border-y border-white/10">
              {RESEARCH.map((r, i) => (
                <li key={r.tag}>
                  <Link
                    href="/politique-de-recherche"
                    className="group flex items-center gap-6 py-5"
                  >
                    <span className="font-[family-name:var(--font-poppins)] text-[14px] text-[#3EDB34]">
                      0{i + 1}
                    </span>
                    <span className="flex-1">
                      <span className="block text-[12px] tracking-[2px] text-white/60 uppercase">
                        {r.tag}
                      </span>
                      <span className="mt-1 block text-[18px] font-medium">{r.label}</span>
                    </span>
                    <ArrowRight className="size-5 text-white/60 transition group-hover:translate-x-1 group-hover:text-white" />
                  </Link>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap gap-4 text-[15px] font-semibold">
              <Link
                href="/politique-de-recherche"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[#1E0B3D] hover:bg-[#F4EEFD]"
              >
                Politique de recherche <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/publication"
                className="inline-flex items-center gap-2 rounded-full px-6 py-3 ring-1 ring-white/30 hover:bg-white/10"
              >
                Publications
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-5 grid-rows-[220px_180px] gap-3 sm:grid-rows-[280px_220px]">
            <img
              src={photo('recherche-anatomie')}
              alt="Étudiants étudiant une planche d’anatomie"
              loading="lazy"
              className="col-span-5 size-full rounded-3xl object-cover"
            />
            <img
              src={photo('formation-biologie')}
              alt="Étudiante au microscope au laboratoire"
              loading="lazy"
              className="col-span-3 size-full rounded-3xl object-cover"
            />
            <div className="col-span-2 flex flex-col justify-end rounded-3xl bg-[#670CD7] p-5">
              <FlaskConical className="size-7 text-[#3EDB34]" />
              <p className="mt-3 text-[15px] leading-snug font-medium">
                Laboratoires et salles de simulation
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Campus ─── */}
      <section className="mx-auto max-w-[1240px] px-5 py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionTitle
            eyebrow="Vie universitaire"
            title="Deux campus, une même communauté"
            intro="Un campus vivant où se mêlent cours, travaux pratiques, activités culturelles, sportives et associatives."
          />
          <Link
            href="/campus"
            className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#670CD7] hover:gap-3"
          >
            Découvrir les campus <ArrowRight className="size-4 transition-all" />
          </Link>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {SITE.campuses.map((c, i) => (
            <div
              key={c.name}
              className="flex items-start gap-5 rounded-2xl bg-[#F7F5FB] p-6 ring-1 ring-[#EEE9F6]"
            >
              <span
                className={`grid size-12 shrink-0 place-items-center rounded-xl text-white ${
                  i === 0 ? 'bg-[#670CD7]' : 'bg-[#0ABA00]'
                }`}
              >
                <MapPin className="size-5" />
              </span>
              <div>
                <p className="font-[family-name:var(--font-poppins)] text-[18px] font-semibold text-[#1E0B3D]">
                  {c.name}
                </p>
                <p className="mt-1 text-[15px] text-[#5B5570]">{c.address}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                  {c.phones.map((p) => (
                    <a
                      key={p}
                      href={`tel:${p.replace(/\s/g, '')}`}
                      className="inline-flex items-center gap-1.5 text-[#3B3552] hover:text-[#670CD7]"
                    >
                      <Phone className="size-3.5" /> {p}
                    </a>
                  ))}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <CampusGallery photos={GALLERY} />
        </div>
      </section>

      {/* ─── Admission ─── */}
      <section className="px-5">
        <div className="mx-auto grid max-w-[1240px] overflow-hidden rounded-[32px] bg-[#670CD7] text-white lg:grid-cols-[1.1fr_0.9fr]">
          <div className="p-8 sm:p-12 lg:p-16">
            <SectionTitle
              light
              eyebrow="Admissions"
              title="Rejoindre l’IUP-Santé en quatre étapes"
            />
            <ol className="mt-10 grid gap-4 sm:grid-cols-2">
              {STEPS.map((s, i) => (
                <li key={s.step} className="rounded-2xl bg-white/10 p-5 ring-1 ring-white/15">
                  <span className="grid size-9 place-items-center rounded-full bg-white font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-[#670CD7]">
                    {i + 1}
                  </span>
                  <p className="mt-4 text-[16px] font-medium">{s.label}</p>
                </li>
              ))}
            </ol>
            <Link
              href="/admission"
              className="mt-10 inline-flex items-center gap-2 rounded-full bg-[#0ABA00] px-7 py-4 text-[15px] font-semibold text-white transition hover:bg-[#089A00]"
            >
              Commencer ma candidature <ArrowRight className="size-4" />
            </Link>
          </div>
          <img
            src={photo('admission-diplomee')}
            alt="Diplômée de l’IUP-Santé en toge"
            loading="lazy"
            className="h-72 w-full object-cover object-top lg:h-full"
          />
        </div>
      </section>

      {/* ─── Actualités ─── */}
      {news.length > 0 && (
        <section className="mx-auto max-w-[1240px] px-5 py-20 md:py-28">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionTitle eyebrow="Actualités" title="Actu santé" />
            <Link
              href="/actualites"
              className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#670CD7] hover:gap-3"
            >
              Toutes les actualités <ArrowRight className="size-4 transition-all" />
            </Link>
          </div>
          <ul className="mt-10 grid gap-8 md:grid-cols-3">
            {news.map((a) => (
              <li key={a.slug}>
                <Link href={`/actualites/${a.slug}`} className="group block">
                  <div className="overflow-hidden rounded-3xl">
                    <img
                      src={img(a.cover)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <p className="mt-5 flex items-center gap-3 text-[13px]">
                    <span className="rounded-full bg-[#F4EEFD] px-3 py-1 font-semibold text-[#670CD7]">
                      Actu santé
                    </span>
                    <span className="text-[#8A84A0]">{articleDate(a.date)}</span>
                  </p>
                  <h3 className="mt-3 font-[family-name:var(--font-poppins)] text-[19px] leading-snug font-semibold text-[#1E0B3D] group-hover:text-[#670CD7]">
                    {a.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-[15px] leading-6 text-[#5B5570]">
                    {plain(a.excerpt)}
                  </p>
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
    <section className="bg-[#F7F5FB] py-16 md:py-20">
      <div className="mx-auto max-w-[1240px] px-5">
        <Eyebrow>Chiffres clés</Eyebrow>
        <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-[#E6DDF5] sm:grid-cols-3 lg:grid-cols-6">
          {figures.map((c) => (
            <div key={c.label} className="bg-white px-6 py-8 text-center">
              <dd className="font-[family-name:var(--font-poppins)] text-[36px] leading-none font-semibold text-[#670CD7] md:text-[42px]">
                {c.value}
              </dd>
              <dt className="mt-3 text-[15px] text-[#5B5570]">{c.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

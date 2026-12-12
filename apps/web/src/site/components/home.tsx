/* eslint-disable @next/next/no-img-element -- photos du site servies telles quelles depuis public */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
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
import { CampusStrip, FormationsIndex, type HomeFormation } from './home-interactive';

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function toHome(f: Formation): HomeFormation {
  const first = f.presentation.find((b) => b.t === 'p');
  return {
    slug: f.slug,
    code: f.code.replace(/\s+/g, ''),
    title: `${f.name}${f.option ? ` – ${f.option}` : ''}`,
    level: f.kind === 'professionnel' ? 'Formation professionnelle' : f.name.split(' ')[0]!,
    years: f.years.replace(/^0/, ''),
    summary: first && first.t === 'p' ? plain(first.html) : '',
    image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
  };
}

const serif = 'font-[family-name:var(--font-serif)]';
const wrap = 'mx-auto max-w-[1320px] px-6';

/** Lien texte souligné, style éditorial. */
function TextLink({ href, children, light }: { href: string; children: string; light?: boolean }) {
  return (
    <Link
      href={href}
      className={`group inline-flex items-center gap-2 border-b pb-1 text-[15px] font-medium transition ${
        light
          ? 'border-white/50 text-white hover:border-white'
          : 'border-[#16112B] text-[#16112B] hover:border-[#670CD7] hover:text-[#670CD7]'
      }`}
    >
      {children}
      <ArrowUpRight className="size-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
    </Link>
  );
}

const PILLARS = [
  {
    title: 'Habilitation et agrément',
    text: 'Diplômes du système LMD habilités par le Ministère de l’Enseignement Supérieur (MESRI) ; formations professionnelles agréées par le Ministère de la Formation Professionnelle.',
  },
  {
    title: 'La pratique au cœur',
    text: 'Salles de simulation, mannequins et laboratoires : les gestes du métier s’apprennent en les répétant, encadrés.',
  },
  {
    title: 'Un encadrement de proximité',
    text: 'Des enseignants et des professionnels de santé qui accompagnent chaque étudiant tout au long de son parcours.',
  },
  {
    title: 'Des programmes alignés',
    text: 'Des formations en adéquation avec les besoins du système de santé et conformes aux standards nationaux et internationaux.',
  },
  {
    title: 'Recherche et innovation',
    text: 'Une recherche scientifique de qualité, éthique et utile, ouverte aux étudiants comme aux enseignants.',
  },
  {
    title: 'Une communauté ouverte',
    text: 'Ouvert à tous les candidats remplissant les conditions requises, sans distinction d’origine, de religion ni de nationalité.',
  },
];

export function HomePage() {
  const universitaire = FORMATIONS.filter((f) => f.kind === 'universitaire').map(toHome);
  const professionnel = FORMATIONS.filter((f) => f.kind === 'professionnel').map(toHome);
  const rentree = SLIDES[0];
  const [lead, ...news] = ARTICLES.slice(0, 4);

  return (
    <>
      {/* ─── Ouverture ─── */}
      <section className="border-b border-[#E6E2DA]">
        <div className="mx-auto grid max-w-[1320px] lg:grid-cols-12">
          <div className="order-2 flex flex-col justify-between gap-12 px-6 pt-10 pb-12 lg:order-1 lg:col-span-5 lg:py-16 lg:pr-12">
            <Eyebrow>Institut Universitaire Professionnel en Santé</Eyebrow>
            <div>
              <h1
                className={`${serif} text-[44px] leading-[1.02] font-light tracking-[-0.025em] text-[#16112B] sm:text-[56px] xl:text-[68px]`}
              >
                Formons aujourd’hui les professionnels de santé{' '}
                <em className="text-[#670CD7]">de demain.</em>
              </h1>
              <p className="mt-8 max-w-[460px] text-[17px] leading-7 text-[#4A4660]">
                À l’IUP-Santé, développez vos compétences, construisez votre avenir professionnel et
                participez à l’amélioration des systèmes de santé.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5">
                <Link
                  href="/admission"
                  className="inline-flex items-center gap-2 bg-[#16112B] px-7 py-4 text-[13px] font-semibold tracking-[0.1em] text-white uppercase transition hover:bg-[#670CD7]"
                >
                  Déposer une candidature <ArrowRight className="size-4" />
                </Link>
                <TextLink href="/formations">Découvrir nos formations</TextLink>
              </div>
            </div>
            {rentree && (
              <Link
                href={rentree.href}
                className="group grid grid-cols-[auto_1fr_auto] items-center gap-5 border-t border-[#E6E2DA] pt-6"
              >
                <span className="text-[12px] font-semibold tracking-[0.2em] text-[#670CD7] uppercase">
                  Agenda
                </span>
                <span className="text-[15px] text-[#16112B]">
                  {rentree.title}
                  <span className="block text-[14px] text-[#6B6780]">{rentree.subtitle}</span>
                </span>
                <ArrowUpRight className="size-5 text-[#16112B] transition group-hover:text-[#670CD7]" />
              </Link>
            )}
          </div>
          <figure className="relative order-1 lg:order-2 lg:col-span-7">
            <img
              src={photo('hero-travaux-pratiques')}
              alt="Étudiantes de l’IUP-Santé en travaux pratiques de soins"
              fetchPriority="high"
              className="aspect-[4/3] w-full object-cover lg:absolute lg:inset-0 lg:aspect-auto lg:h-full"
            />
            <figcaption className="absolute bottom-0 left-0 bg-white px-5 py-3 text-[13px] text-[#4A4660] max-lg:hidden">
              Travaux pratiques de soins — Dakar · Thiès
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ─── 01 L'institut ─── */}
      <section className={`${wrap} py-24 md:py-32`}>
        <Eyebrow index="01">L’institut</Eyebrow>
        <p
          className={`${serif} mt-10 max-w-[1080px] text-[30px] leading-[1.25] font-light tracking-[-0.01em] text-[#16112B] md:text-[44px]`}
        >
          Depuis plus de dix ans, l’IUP-Santé forme au Sénégal{' '}
          <em className="text-[#670CD7]">infirmiers, sages-femmes, biologistes</em> et cadres de
          santé, et s’affirme comme un acteur de référence en Afrique de l’Ouest.
        </p>
        <div className="mt-16 grid gap-12 lg:grid-cols-12">
          <figure className="lg:col-span-5">
            <img
              src={photo('institut-facade')}
              alt="Façade de l’IUP-Santé"
              loading="lazy"
              className="aspect-[4/5] w-full object-cover"
            />
            <figcaption className="mt-3 text-[13px] text-[#6B6780]">
              L’entrée de l’institut.
            </figcaption>
          </figure>
          <div className="flex flex-col justify-between gap-12 lg:col-span-6 lg:col-start-7">
            <div className="space-y-5 text-[17px] leading-8 text-[#4A4660]">
              <p>
                L’Institut Universitaire Professionnel en Santé est un établissement privé
                d’enseignement supérieur qui participe à la mission de service public de formation
                professionnelle, d’enseignement supérieur et de recherche dans le domaine de la
                santé.
              </p>
              <p>
                Il offre un environnement académique moderne et inclusif, ouvert sur le monde,
                favorisant la réussite, l’innovation et le développement durable.
              </p>
            </div>
            <dl className="grid grid-cols-2 border-t border-[#16112B]">
              {[
                ['+10 ans', 'd’expérience dans la formation en santé'],
                ['2 campus', 'Dakar et Thiès'],
              ].map(([value, label]) => (
                <div key={value} className="border-b border-[#E6E2DA] py-6 pr-6">
                  <dt className={`${serif} text-[40px] font-light text-[#16112B]`}>{value}</dt>
                  <dd className="mt-1 text-[14px] text-[#6B6780]">{label}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-x-8 gap-y-4">
              <TextLink href="/institut">Découvrir notre institut</TextLink>
              <TextLink href="/mission-vision-valeurs">Mission, vision, valeurs</TextLink>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 02 Formations ─── */}
      <section className="bg-[#F6F4EF] py-24 md:py-32">
        <div className={wrap}>
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Eyebrow index="02">Formations</Eyebrow>
              <h2
                className={`${serif} mt-8 text-[40px] leading-[1.05] font-light tracking-[-0.02em] text-[#16112B] md:text-[56px]`}
              >
                Choisir son métier de la santé
              </h2>
            </div>
            <p className="text-[17px] leading-8 text-[#4A4660] lg:col-span-5 lg:col-start-8 lg:self-end">
              Licences, masters et formations professionnelles : des programmes exigeants, tournés
              vers la pratique et l’exercice du métier.
            </p>
          </div>
          <div className="mt-16">
            <FormationsIndex universitaire={universitaire} professionnel={professionnel} />
          </div>
        </div>
      </section>

      {/* ─── Slogan sur la photo du campus ─── */}
      <section className="relative isolate flex min-h-[70vh] items-end overflow-hidden">
        <img
          src={photo('campus-iup-vue-du-ciel')}
          alt="Les étudiants de l’IUP-Santé forment les lettres « IUP » sur la pelouse du campus"
          loading="lazy"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgba(22,17,43,0.85)_0%,rgba(22,17,43,0.15)_60%)]" />
        <div className={`${wrap} w-full pt-40 pb-16`}>
          <p
            className={`${serif} max-w-[900px] text-[40px] leading-[1.05] font-light text-white md:text-[72px]`}
          >
            « Venez vite travailler <em>pour la santé.</em> »
          </p>
        </div>
      </section>

      {/* ─── 03 Pourquoi ─── */}
      <section className={`${wrap} py-24 md:py-32`}>
        <div className="grid gap-16 lg:grid-cols-12">
          <div className="lg:sticky lg:top-36 lg:col-span-4 lg:self-start">
            <Eyebrow index="03">Pourquoi l’IUP-Santé</Eyebrow>
            <h2
              className={`${serif} mt-8 text-[38px] leading-[1.08] font-light tracking-[-0.02em] text-[#16112B] md:text-[48px]`}
            >
              Apprendre le métier <em className="text-[#670CD7]">en le pratiquant.</em>
            </h2>
          </div>
          <ol className="grid gap-x-12 sm:grid-cols-2 lg:col-span-7 lg:col-start-6">
            {PILLARS.map((p, i) => (
              <li key={p.title} className="border-t border-[#16112B] pt-6 pb-12">
                <span className="text-[13px] text-[#8A8698]">{String(i + 1).padStart(2, '0')}</span>
                <h3 className={`${serif} mt-3 text-[24px] font-normal text-[#16112B]`}>
                  {p.title}
                </h3>
                <p className="mt-3 text-[15px] leading-7 text-[#4A4660]">{p.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── 04 Recherche ─── */}
      <section className="bg-[#16112B] py-24 text-white md:py-32">
        <div className={`${wrap} grid gap-16 lg:grid-cols-12`}>
          <div className="lg:col-span-6">
            <Eyebrow light index="04">
              Recherche & innovation
            </Eyebrow>
            <h2
              className={`${serif} mt-8 text-[38px] leading-[1.08] font-light tracking-[-0.02em] md:text-[52px]`}
            >
              Une recherche de qualité, <em className="text-[#B78CF5]">éthique et utile.</em>
            </h2>
            <ul className="mt-14 border-t border-white/20">
              {RESEARCH.map((r) => (
                <li key={r.tag} className="border-b border-white/20">
                  <Link
                    href="/politique-de-recherche"
                    className="group grid grid-cols-[130px_1fr_auto] items-baseline gap-4 py-6"
                  >
                    <span className="text-[12px] font-semibold tracking-[0.18em] text-white/50 uppercase">
                      {r.tag}
                    </span>
                    <span className={`${serif} text-[22px] font-light md:text-[26px]`}>
                      {r.label}
                    </span>
                    <ArrowUpRight className="size-5 text-white/50 transition group-hover:text-white" />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
              <TextLink light href="/politique-de-recherche">
                Politique de recherche
              </TextLink>
              <TextLink light href="/publication">
                Publications
              </TextLink>
            </div>
          </div>
          <figure className="lg:col-span-5 lg:col-start-8">
            <img
              src={photo('recherche-anatomie')}
              alt="Étudiants étudiant une planche d’anatomie"
              loading="lazy"
              className="aspect-[4/5] w-full object-cover object-[35%_center]"
            />
            <figcaption className="mt-3 text-[13px] text-white/60">Séance d’anatomie.</figcaption>
          </figure>
        </div>
      </section>

      {/* ─── 05 Campus ─── */}
      <section className="overflow-hidden py-24 md:py-32">
        <div className={wrap}>
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Eyebrow index="05">Vie universitaire</Eyebrow>
              <h2
                className={`${serif} mt-8 text-[38px] leading-[1.08] font-light tracking-[-0.02em] text-[#16112B] md:text-[52px]`}
              >
                Deux campus, une même communauté.
              </h2>
            </div>
            <dl className="grid gap-8 sm:grid-cols-2 lg:col-span-6 lg:col-start-7 lg:self-end">
              {SITE.campuses.map((c) => (
                <div key={c.name} className="border-t border-[#16112B] pt-5">
                  <dt className={`${serif} text-[24px] text-[#16112B]`}>{c.name}</dt>
                  <dd className="mt-2 text-[15px] leading-7 text-[#4A4660]">
                    {c.address}
                    {c.phones.map((p) => (
                      <a
                        key={p}
                        href={`tel:${p.replace(/\s/g, '')}`}
                        className="block hover:text-[#670CD7]"
                      >
                        {p}
                      </a>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="mt-16 pl-6 xl:pl-[max(24px,calc((100vw-1320px)/2+24px))]">
          <CampusStrip photos={GALLERY.slice(1)} />
        </div>
      </section>

      {/* ─── 06 Admission ─── */}
      <section className="bg-[#670CD7] py-24 text-white md:py-28">
        <div className={wrap}>
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Eyebrow light index="06">
                Admission
              </Eyebrow>
              <h2
                className={`${serif} mt-8 text-[38px] leading-[1.08] font-light tracking-[-0.02em] md:text-[52px]`}
              >
                Rejoindre l’IUP-Santé.
              </h2>
            </div>
            <div className="lg:col-span-5 lg:col-start-8 lg:self-end">
              <Link
                href="/admission"
                className="inline-flex items-center gap-2 bg-white px-7 py-4 text-[13px] font-semibold tracking-[0.1em] text-[#16112B] uppercase transition hover:bg-[#16112B] hover:text-white"
              >
                Commencer ma candidature <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <ol className="mt-16 grid border-t border-white/30 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li
                key={s.step}
                className="border-b border-white/30 py-8 sm:pr-8 lg:border-r lg:border-b-0 lg:pl-8 lg:first:pl-0 lg:last:border-r-0"
              >
                <span className={`${serif} text-[56px] leading-none font-light text-white/90`}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <Link href={s.href} className="mt-6 block text-[17px] hover:underline">
                  {s.label}
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ─── 07 Actualités ─── */}
      {lead && (
        <section className={`${wrap} py-24 md:py-32`}>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow index="07">Actualités</Eyebrow>
              <h2
                className={`${serif} mt-8 text-[38px] leading-[1.08] font-light tracking-[-0.02em] text-[#16112B] md:text-[52px]`}
              >
                Actu santé
              </h2>
            </div>
            <TextLink href="/actualites">Toutes les actualités</TextLink>
          </div>
          <div className="mt-14 grid gap-12 lg:grid-cols-12">
            <Link href={`/actualites/${lead.slug}`} className="group lg:col-span-7">
              <div className="overflow-hidden">
                <img
                  src={img(lead.cover)}
                  alt=""
                  loading="lazy"
                  className="aspect-[16/10] w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                />
              </div>
              <p className="mt-6 text-[13px] text-[#6B6780]">
                <span className="font-semibold tracking-[0.18em] text-[#670CD7] uppercase">
                  Actu santé
                </span>{' '}
                · {articleDate(lead.date)}
              </p>
              <h3
                className={`${serif} mt-3 text-[28px] leading-snug font-light text-[#16112B] group-hover:text-[#670CD7] md:text-[34px]`}
              >
                {lead.title}
              </h3>
              <p className="mt-3 line-clamp-2 max-w-[640px] text-[16px] leading-7 text-[#4A4660]">
                {plain(lead.excerpt)}
              </p>
            </Link>
            <ul className="border-t border-[#16112B] lg:col-span-5">
              {news.map((a) => (
                <li key={a.slug} className="border-b border-[#E6E2DA]">
                  <Link
                    href={`/actualites/${a.slug}`}
                    className="group grid grid-cols-[1fr_110px] gap-5 py-6"
                  >
                    <span>
                      <span className="text-[13px] text-[#6B6780]">{articleDate(a.date)}</span>
                      <span
                        className={`${serif} mt-2 block text-[20px] leading-snug font-light text-[#16112B] group-hover:text-[#670CD7]`}
                      >
                        {a.title}
                      </span>
                    </span>
                    <img
                      src={img(a.cover)}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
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
    <section className="border-t border-[#E6E2DA] py-20">
      <div className={wrap}>
        <Eyebrow>En chiffres</Eyebrow>
        <dl className="mt-10 grid grid-cols-2 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
          {figures.map((c) => (
            <div key={c.label} className="border-l border-[#E6E2DA] pl-5">
              <dd
                className={`${serif} text-[44px] leading-none font-light text-[#16112B] md:text-[56px]`}
              >
                {c.value}
              </dd>
              <dt className="mt-3 text-[14px] text-[#6B6780]">{c.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { ARTICLES } from '../content/articles';
import { CAMPUS_LIFE, COUNTERS, HOME_FORMATIONS, RESEARCH, img } from '../content/site';
import { Eyebrow, RotatingBadge, Title } from './chrome';
import { getLang, getT } from '../i18n/server';
import { articleDate } from './format';
import { HomeSlider } from './slider';

/** Un battement de l'électrocardiogramme (265 unités de large, ligne de base à y = 65). */
const BEAT = 'h116 l9,-30 l13,59 l13,-50 l8,21 h19 l13,-62 l13,108 l13,-46 h24 l7,-30 l9,53 l8,-23';
const BEATS = 14;

/**
 * Tracé d'électrocardiogramme qui touche le slogan par son point et file jusqu'au bord de l'écran.
 * Le tracé est dessiné deux fois : une ligne douce, et une ligne vive que révèle une lumière mobile (globals.css).
 */
function Heartbeat({ side }: { side: 'left' | 'right' }) {
  const width = 265 * BEATS + 50;
  const left = side === 'left';
  const path = `M0,65 ${Array(BEATS).fill(BEAT).join(' ')} h50`;
  const dot = left ? width - 5 : 5;
  const trace = (className: string) => (
    <svg
      viewBox={`0 0 ${width} 124`}
      className={`absolute top-0 h-full w-auto max-w-none overflow-visible ${left ? 'right-0' : 'left-0'} ${className}`}
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth={4.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={dot} cy={65} r={5.5} fill="currentColor" />
    </svg>
  );
  return (
    <div className="relative h-[22px] min-w-0 flex-1 overflow-x-clip sm:h-8 lg:h-10" aria-hidden>
      {trace('text-white/45')}
      <div className={`site-ecg-light absolute inset-0 ${left ? '' : 'site-ecg-light-late'}`}>
        {trace('text-white')}
      </div>
    </div>
  );
}

/** Bande du slogan : signature des brochures de l'école, en blanc, entre deux électrocardiogrammes. */
export async function SloganBand() {
  const T = await getT();
  const lang = await getLang();
  const slogan = T('Venez vite travailler pour la santé !');
  return (
    // data-no-reveal : bande figée, hors apparitions et parallaxe (le slogan chevauchait le trait vert).
    <div
      data-no-reveal
      className="overflow-hidden border-b-[7px] border-[#0ABA00] bg-[#670CD7] py-4"
    >
      <div className="flex items-center gap-2 sm:gap-4">
        <Heartbeat side="left" />
        <p className="site-ecg-slogan relative shrink-0 text-center">
          {lang === 'fr' ? (
            <img
              src={img('slogan-sante.svg')}
              alt={slogan}
              width={1266}
              height={172}
              className="h-auto w-[46vw] max-w-[420px] sm:w-[36vw]"
            />
          ) : (
            <span className="font-[family-name:var(--font-rocksalt)] text-[13px] text-white sm:text-[20px] lg:text-[24px]">
              {slogan}
            </span>
          )}
        </p>
        <Heartbeat side="right" />
      </div>
    </div>
  );
}

export async function HomePage() {
  const T = await getT();
  const lang = await getLang();
  const [lead, ...others] = ARTICLES;
  return (
    <>
      <HomeSlider />
      <SloganBand />

      {/* Présentation */}
      <section className="mx-auto grid max-w-[1140px] items-center gap-12 px-4 py-16 md:grid-cols-2">
        <div>
          <Eyebrow>{T('Présentation')}</Eyebrow>
          <p className="mt-5 font-[family-name:var(--font-roboto)] text-[22px] leading-[1.5] font-black text-[#0ABA00]">
            {T(
              'Avec + 10 ans d’expérience, IUP-Santé occupe aujourd’hui une place de leader dans la formation des professionnels de la santé.',
            )}
          </p>
          <div className="mt-6 space-y-1 text-justify text-[16px] leading-[1.6] text-[#333]">
            <p>
              {T(
                'L’Institut Universitaire Professionnel en Santé (IUP-Santé) est un Établissement Privé d’Enseignement Supérieur qui, par son engagement, s’impose comme un acteur majeur de la sous-région ouest-africaine pour la formation, la recherche et l’innovation dans les domaines de la santé.',
              )}
            </p>
            <p>
              {T(
                'IUP-Santé contribue au mieux-être collectif, grâce à une ouverture sur le monde, un environnement d’études propice et une culture de développement durable.',
              )}
            </p>
          </div>
          <Link
            href="/institut"
            className="mt-10 inline-flex items-center gap-3 text-[15px] text-[#670CD7]"
          >
            {T('En savoir plus')} <ArrowRight className="size-5 stroke-[1.5]" />
          </Link>
        </div>
        <div className="relative">
          <img
            src={img('2025-08-IUP-Sante-images-1-2-600x600.webp')}
            alt={T("Étudiante de l'IUP-Santé")}
            className="mx-auto aspect-square w-full max-w-[480px] object-contain"
          />
        </div>
      </section>

      {/* Formations */}
      <section className="bg-[#F7F4FE] py-16">
        <div className="mx-auto max-w-[1140px] px-4">
          <div className="flex items-start justify-between gap-6">
            <div>
              <Eyebrow>{T('Programmes universitaires et professionnels')}</Eyebrow>
              <Title className="mt-4">{T('Formations')}</Title>
              <p className="mt-5 text-[16px] text-[#23014E]">
                {T(
                  'L’institut Universitaire Professionnel en Santé (IUP-SANTE) offre les formations diplomates suivantes :',
                )}
              </p>
            </div>
            <RotatingBadge className="relative hidden shrink-0 md:block" />
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-[1.9fr_1fr_1fr]">
            <div className="site-light relative min-h-[420px] overflow-hidden">
              <img
                src={img('2025-11-Iupsante-image.webp')}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
              <div className="absolute inset-x-7 bottom-7 text-white">
                <p className="font-[family-name:var(--font-roboto)] text-[26px] font-black">
                  {T('Venez vite travailler pour la santé.')}
                </p>
                <p className="mt-3 text-justify text-[15px] font-semibold">
                  {T(
                    'En devenant étudiant à l’IUP-Santé, vous sortez de votre zone de confort et entrez dans un environnement d’apprentissage rigoureux et actif.',
                  )}
                </p>
              </div>
            </div>
            {HOME_FORMATIONS.slice(0, 2).map((f) => (
              <HomeFormationCard key={f.code} {...f} />
            ))}
          </div>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {HOME_FORMATIONS.slice(2).map((f) => (
              <HomeFormationCard key={f.code} {...f} wide />
            ))}
          </div>
        </div>
      </section>

      {/* Recherche & Innovation */}
      <section className="mx-auto max-w-[1140px] px-4 py-16">
        <Eyebrow>{T('Explorer')}</Eyebrow>
        <h2 className="mt-4 font-[family-name:var(--font-roboto)] text-[34px] text-[#670CD7]">
          {T('Recherche')} <span className="text-[#0ABA00]">&amp;</span> {T('Innovation')}
        </h2>
        <p className="mt-5 text-[16px] text-[#23014E]">
          {T(
            'L’Institut Universitaire Professionnel en Santé (IUP-Santé) s’engage à promouvoir une recherche scientifique de qualité, éthique et utile',
          )}
        </p>
        <div className="mt-10 grid gap-10 md:grid-cols-3">
          {RESEARCH.map((r) => (
            <Link key={r.tag} href="/politique-de-recherche" className="group block">
              <span className="site-light relative block overflow-hidden ">
                <img src={r.image} alt={T(r.tag)} className="aspect-square w-full object-cover" />
              </span>
              <div className="flex min-h-[84px] items-center justify-between gap-4 bg-[#670CD7] px-5 py-4 text-[16px] leading-[1.4] text-white">
                <span>{T(r.label)}</span>
                <ArrowRight className="size-7 shrink-0 stroke-[1.5] transition group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Vie de campus */}
      <section className="bg-gradient-to-r from-[#F0FFF0] via-[#F3F0FB] to-[#DCC8F7] py-16">
        <div className="mx-auto max-w-[1140px] px-4">
          <Eyebrow>{T('Communauté')}</Eyebrow>
          <Title className="mt-4">{T('Vie de campus')}</Title>
          <p className="mt-5 text-[16px] text-[#23014E]">
            {T(
              'Un campus vivant où se mêlent activités sportives, culturelles, associatives et services aux étudiants.',
            )}
          </p>
          <div className="mt-8 grid gap-3 md:grid-cols-[1.95fr_1fr_1fr]">
            <div className="site-light relative min-h-[400px] overflow-hidden">
              <img
                src={img('2025-07-0J9A0710-1.webp')}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/70 to-black/10" />
              <div className="absolute bottom-10 left-[180px] text-white max-md:left-6">
                <p className="text-[21px]">{T('Communauté')}</p>
                <p className="text-[40px] leading-[1.25] font-semibold">{T('Vie étudiante')}</p>
                <p className="mt-3 text-[16px] font-semibold">
                  {T('Campus animé entre culture, sport et engagement.')}
                </p>
                <Link
                  href="/campus#vie-etudiante"
                  className="mt-5 inline-block text-[16px] hover:underline"
                >
                  {T('En savoir plus')}
                </Link>
              </div>
            </div>
            {CAMPUS_LIFE.slice(0, 2).map((c) => (
              <div key={c.label} className="site-light relative min-h-[400px] overflow-hidden">
                <img src={c.image} alt="" className="absolute inset-0 size-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute inset-x-5 bottom-6 text-white">
                  <p className="text-[20px] font-semibold">{T(c.label)}</p>
                  <p className="text-[15px]">{T(c.text)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {CAMPUS_LIFE.slice(2).map((c) => (
              <div key={c.label} className="site-light relative min-h-[220px] overflow-hidden">
                <img src={c.image} alt="" className="absolute inset-0 size-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute inset-x-5 bottom-6 text-white">
                  <p className="text-[20px] font-semibold">{T(c.label)}</p>
                  <p className="text-[15px]">{T(c.text)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Actualités */}
      {lead && (
        <section className="bg-[#F6F6F6] py-16">
          <div className="mx-auto max-w-[1140px] px-4">
            <Eyebrow>{T('En savoir plus')}</Eyebrow>
            <Title className="mt-4">{T('Actualités')}</Title>
            <div className="mt-6 grid gap-10 md:grid-cols-2">
              <Link href={`/actualites/${lead.slug}`} className="group">
                <span className="site-light relative block overflow-hidden rounded-[10px] border border-[#ddd]">
                  <img src={img(lead.cover)} alt="" className="aspect-[4/3] w-full object-cover" />
                </span>
                <p className="mt-6 text-[24px] leading-[1.25] font-medium text-[#333] group-hover:text-[#670CD7]">
                  {T(lead.title)}
                </p>
                <p className="mt-3 text-[13px] text-[#999]">{articleDate(lead.date, lang)}</p>
              </Link>
              <ul>
                {others.map((a) => (
                  <li key={a.slug} className="border-b border-[#670CD7] py-5 first:pt-0">
                    <Link href={`/actualites/${a.slug}`} className="group flex gap-4">
                      <span className="site-light relative block overflow-hidden size-20 shrink-0">
                        <img src={img(a.cover)} alt="" className="size-full object-cover" />
                      </span>
                      <div>
                        <p className="text-[14px] leading-[1.25] font-medium text-[#0ABA00] group-hover:underline">
                          {T(a.title)}
                        </p>
                        <p className="mt-2 text-[13px] text-[#999]">{articleDate(a.date, lang)}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      <KeyFigures />
    </>
  );
}

async function HomeFormationCard({
  code,
  label,
  image,
  f,
  wide,
}: (typeof HOME_FORMATIONS)[number] & { wide?: boolean }) {
  const T = await getT();
  return (
    <div
      className={`site-light group relative overflow-hidden ${wide ? 'min-h-[280px]' : 'min-h-[420px]'}`}
    >
      <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
      <div className="absolute inset-x-7 bottom-7 text-white">
        <p className="font-[family-name:var(--font-roboto)] text-[28px] font-black">{code}</p>
        <p className="mt-2 text-[15px] font-semibold">{T(label)}</p>
        <div className="mt-6 flex flex-wrap items-center gap-5 text-[15px] font-semibold">
          <Link href="/admission" className="flex items-center gap-2 hover:text-[#0ABA00]">
            {T('S’inscrire')} <ArrowRight className="size-5 stroke-[1.5]" />
          </Link>
          <Link href={`/${f.slug}`} className="text-white/85 hover:text-white">
            {T('En savoir plus')}
          </Link>
        </div>
      </div>
    </div>
  );
}

/** « Chiffres clés » (accueil, Qui sommes-nous, Mission – Vision – Valeurs). */
export async function KeyFigures() {
  const T = await getT();
  return (
    <section className="overflow-hidden bg-[#670CD7] py-16 text-white">
      <div className="mx-auto grid max-w-[1140px] items-center gap-12 px-4 md:grid-cols-2">
        <div>
          <Eyebrow light>{T('Chiffres clés')}</Eyebrow>
          <p className="mt-4 font-[family-name:var(--font-roboto)] text-[30px] leading-[1.25] font-bold tracking-tight">
            {T('Venez vite travailler')}
            <br />
            {T('pour la santé.')}
          </p>
          <dl className="mt-10 grid grid-cols-3 gap-y-10">
            {COUNTERS.map((c) => (
              <div key={c.label} className="border-l-[3px] border-[#0ABA00] text-center">
                <dd className="font-[family-name:var(--font-roboto)] text-[40px] leading-none font-bold text-[#0ABA00] md:text-[50px]">
                  {c.value}
                </dd>
                <dt className="mt-3 text-[18px]">{T(c.label)}</dt>
              </div>
            ))}
          </dl>
        </div>
        {/* L'image d'origine contient l'anneau et le texte, figés : on n'en garde que la photo ronde du centre. */}
        <div className="relative mx-auto aspect-square w-full max-w-[520px]">
          <div
            className="site-ring absolute top-[7.1%] left-[5.9%] size-[88.2%] rounded-full"
            aria-hidden
          >
            <span className="site-ring-spark" />
          </div>
          <img
            src={img('2025-08-IUP-sante-3-600x600.webp')}
            alt={T("Étudiantes de l'IUP-Santé")}
            className="absolute inset-0 size-full [clip-path:circle(27%_at_50%_51.1%)]"
          />
          <RotatingBadge light className="absolute top-[2.4%] left-[71.5%] size-[25.5%]" />
        </div>
      </div>
    </section>
  );
}

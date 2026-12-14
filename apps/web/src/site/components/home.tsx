/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { ARTICLES } from '../content/articles';
import { CAMPUS_LIFE, COUNTERS, HOME_FORMATIONS, RESEARCH, img } from '../content/site';
import { Eyebrow, RotatingBadge, Title } from './chrome';
import { getT } from '../i18n/server';
import { articleDate } from './format';
import { HomeSlider } from './slider';

export async function SloganBand() {
  const T = await getT();
  return (
    <div className="border-b-[14px] border-[#0ABA00] bg-[#670CD7] py-3 text-center">
      <p className="font-[Brotherhood,var(--font-roboto)] text-[30px] font-bold text-white [font-synthesis:none] md:text-[40px]">
        {T('Venez vite travailler pour la santé !')}
      </p>
    </div>
  );
}

export async function HomePage() {
  const T = await getT();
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
            className="mx-auto aspect-square w-full max-w-[440px] rounded-[50%_50%_48%_52%/55%_50%_50%_45%] object-cover"
          />
          <RotatingBadge className="absolute -top-6 right-0 md:-right-6" />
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
            <RotatingBadge className="hidden shrink-0 md:block" />
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-[1.9fr_1fr_1fr]">
            <div className="relative min-h-[420px] overflow-hidden">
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
              <img src={r.image} alt={T(r.tag)} className="aspect-square w-full object-cover" />
              <div className="flex min-h-[120px] items-start justify-between gap-4 bg-[#670CD7] p-5 text-[16px] text-white">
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
            <div className="relative min-h-[400px] overflow-hidden">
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
              <div key={c.label} className="relative min-h-[400px] overflow-hidden">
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
              <div key={c.label} className="relative min-h-[220px] overflow-hidden">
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
                <img
                  src={img(lead.cover)}
                  alt=""
                  className="aspect-[4/3] w-full rounded-[10px] border border-[#ddd] object-cover"
                />
                <p className="mt-6 text-[24px] leading-[1.25] font-medium text-[#333] group-hover:text-[#670CD7]">
                  {lead.title}
                </p>
                <p className="mt-3 text-[13px] text-[#999]">{articleDate(lead.date)}</p>
              </Link>
              <ul>
                {others.map((a) => (
                  <li key={a.slug} className="border-b border-[#670CD7] py-5 first:pt-0">
                    <Link href={`/actualites/${a.slug}`} className="group flex gap-4">
                      <img src={img(a.cover)} alt="" className="size-20 shrink-0 object-cover" />
                      <div>
                        <p className="text-[14px] leading-[1.25] font-medium text-[#0ABA00] group-hover:underline">
                          {a.title}
                        </p>
                        <p className="mt-2 text-[13px] text-[#999]">{articleDate(a.date)}</p>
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
    <div className={`group relative overflow-hidden ${wide ? 'min-h-[280px]' : 'min-h-[420px]'}`}>
      <img
        src={image}
        alt=""
        className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
      />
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
        <div className="relative mx-auto aspect-square w-full max-w-[480px]">
          <div className="absolute inset-0 rounded-full bg-[#4A0AA3]" />
          <div className="absolute inset-[14%] rounded-full bg-[#670CD7]" />
          <img
            src={img('2025-08-IUP-sante-3-600x600.webp')}
            alt={T("Étudiantes de l'IUP-Santé")}
            className="absolute inset-[19%] size-[62%] rounded-full object-cover"
          />
          <RotatingBadge light className="absolute top-0 right-0" />
        </div>
      </div>
    </section>
  );
}

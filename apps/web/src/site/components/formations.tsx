/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { getT } from '../i18n/server';
import { ArrowRight, BookOpen, Clock, FileText, Users } from 'lucide-react';
import Link from 'next/link';
import { FORMATIONS } from '../content/formations';
import { DEFAULT_BANNER, SITE, img } from '../content/site';
import type { Block, Formation } from '../content/types';
import { Eyebrow, Html, PageBanner, Title } from './chrome';
import { FormationTabs } from './formation-tabs';

/** Carte de formation : photo, sigle, durée, « 40 Cours », intitulé, option et lien vers la fiche. */
export async function FormationCard({ f }: { f: Formation }) {
  const T = await getT();
  return (
    <Link href={`/${f.slug}`} className="group relative block min-h-[350px] overflow-hidden">
      <img
        src={img(f.card)}
        alt=""
        className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      <div className="absolute inset-x-4 bottom-5 text-white">
        <div className="flex items-center justify-between gap-2">
          <p className="font-[family-name:var(--font-roboto)] text-[30px] font-bold whitespace-nowrap">
            {T(f.code)}
          </p>
          <div className="flex gap-1 text-[14px] font-bold whitespace-nowrap">
            <span className="px-2.5 py-0.5" style={{ backgroundColor: f.color }}>
              {T(f.years)}
            </span>
            <span className="px-2.5 py-0.5" style={{ backgroundColor: `${f.color}99` }}>
              {T('40 Cours')}
            </span>
          </div>
        </div>
        <p className="mt-2 text-[17px] leading-[1.25]">{T(f.name)}</p>
        {f.option && <p className="mt-1 text-[15px] font-semibold text-[#0ABA00]">{T(f.option)}</p>}
        <p className="mt-5 flex items-center gap-12 text-[15px] font-bold">
          {T('Consulter les détails')} <ArrowRight className="size-7 stroke-[1.5] text-[#0ABA00]" />
        </p>
      </div>
    </Link>
  );
}

export async function FormationsPage() {
  const T = await getT();
  const universitaires = FORMATIONS.filter((f) => f.kind === 'universitaire');
  const professionnelles = FORMATIONS.filter((f) => f.kind === 'professionnel');
  return (
    <>
      <PageBanner title="Formations" crumbs={[{ label: 'Formations' }]} image={DEFAULT_BANNER} />
      <section className="mx-auto max-w-[1140px] px-4 py-14">
        <Eyebrow>{T('Formation')}</Eyebrow>
        <Title className="mt-3">{T('Programmes Universitaire')}</Title>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {universitaires.map((f) => (
            <FormationCard key={f.slug} f={f} />
          ))}
        </div>
        <Title className="mt-24">{T('Programmes Professionnels')}</Title>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {professionnelles.map((f) => (
            <FormationCard key={f.slug} f={f} />
          ))}
        </div>
      </section>
    </>
  );
}

/** Blocs de texte d'une fiche : titres violets, paragraphes justifiés, listes à puces. */
export async function Blocks({ blocks }: { blocks: Block[] }) {
  const T = await getT();
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = (key: number) => {
    if (list.length) {
      out.push(
        <ul key={`ul-${key}`} className="my-3 list-disc space-y-1.5 pl-6">
          {list.map((h, i) => (
            <li key={i}>
              <Html html={T(h)} />
            </li>
          ))}
        </ul>,
      );
      list = [];
    }
  };
  blocks.forEach((b, i) => {
    if (b.t === 'li') {
      list.push(b.html);
      return;
    }
    flush(i);
    if (b.t === 'h')
      out.push(
        <h3
          key={i}
          className="mt-8 mb-4 font-[family-name:var(--font-roboto)] text-[32px] font-bold text-[#670CD7] first:mt-0"
        >
          {T(b.text)}
        </h3>,
      );
    else if (b.t === 'eyebrow')
      out.push(
        <p key={i} className="mt-8 text-[15px] font-semibold tracking-[4px] text-[#23014E]">
          {T(b.text)}
        </p>,
      );
    else if (b.t === 'p')
      out.push(
        <p key={i} className="mb-3 text-justify">
          <Html html={T(b.html)} />
        </p>,
      );
    else out.push(<img key={i} src={img(b.src)} alt="" className="my-6 w-full object-cover" />);
  });
  flush(blocks.length);
  return <div className="text-[16px] leading-[1.6] text-[#7a7a7a]">{out}</div>;
}

const INFO_ICONS = [FileText, BookOpen, Clock, Users];

export async function FormationPage({ f }: { f: Formation }) {
  const T = await getT();
  const others = FORMATIONS.filter((x) => x.slug !== f.slug).slice(0, 4);
  return (
    <>
      <section className="relative overflow-hidden bg-[#670CD7]">
        {f.banner && (
          <img src={img(f.banner)} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        <div className="absolute inset-0 bg-[#670CD7]/75" />
        <div className="relative mx-auto flex min-h-[296px] max-w-[1140px] items-center justify-between gap-6 px-4 py-10 text-white">
          <div>
            <nav aria-label={T("Fil d'Ariane")} className="text-[16px]">
              <Link href="/accueil" className="hover:underline">
                {T('IUP-Santé')}
              </Link>
              <span className="mx-5 text-white/70">/</span>
              <span>
                {T(f.name)}
                {f.option ? ` – ${T(f.option)}` : ''} ({f.code.replace(/ /g, '')})
              </span>
            </nav>
            <p className="mt-12 font-[family-name:var(--font-poppins)] text-[32px] font-semibold">
              {T(f.code)}
            </p>
            <h1 className="mt-3 font-[family-name:var(--font-poppins)] text-[32px] leading-[1.25] font-semibold">
              {T(f.name)}
              {f.option ? ` – ${T(f.option)}` : ''}
            </h1>
          </div>
          <img
            src={SITE.badge}
            alt={T("Habilitation de l'ANAQ-Sup")}
            className="hidden h-[170px] w-auto md:block"
          />
        </div>
      </section>

      <section className="mx-auto grid max-w-[1140px] gap-6 px-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {f.info.map((i, k) => {
          const Icon = INFO_ICONS[k] ?? FileText;
          return (
            <div key={i.label} className="flex items-center gap-3">
              <span className="grid size-[68px] shrink-0 place-items-center rounded-full bg-[#E6E6E6]">
                <Icon className="size-8 stroke-[1.2] text-[#670CD7]" />
              </span>
              <div>
                <p className="text-[18px] font-medium text-[#333]">{T(i.label)}</p>
                <p className="text-[16px] text-[#999]">{T(i.value)}</p>
              </div>
            </div>
          );
        })}
      </section>

      <FormationTabs
        presentation={
          <div className="grid gap-10 md:grid-cols-[1.55fr_1fr]">
            <div className="md:border-r md:border-[#999] md:pr-12">
              <Blocks blocks={f.presentation} />
              <div className="mt-10 flex flex-wrap gap-1">
                <Link
                  href="/admission"
                  className="grid min-h-[60px] w-[214px] place-items-center bg-[#0ABA00] text-[14px] font-bold text-white hover:bg-[#670CD7]"
                >
                  {T('S’inscrire')}
                </Link>
                {f.brochure && (
                  <a
                    href={f.brochure}
                    className="grid min-h-[80px] w-[214px] place-items-center bg-[#670CD7] px-4 text-center text-[14px] font-bold text-white hover:bg-[#0ABA00]"
                  >
                    {T('Télécharger la brochure')} {f.code.replace(/ /g, '')}
                  </a>
                )}
              </div>
            </div>
            <div>
              <h3 className="font-[family-name:var(--font-roboto)] text-[32px] font-bold text-[#670CD7]">
                {T('Frais scolaires')}
              </h3>
              <ul className="mt-4 space-y-4 text-[15px] font-medium text-[#23014E]">
                {f.fees.map((fee) => (
                  <li key={fee.label}>
                    {T(fee.label)} :{' '}
                    <span className="font-bold text-[#0ABA00]">{T(fee.value)}</span>
                  </li>
                ))}
              </ul>
              <h3 className="mt-10 font-[family-name:var(--font-roboto)] text-[32px] font-bold text-[#670CD7]">
                {T('Frais extra-scolaires')}
              </h3>
              <div className="mt-2">
                <Blocks blocks={f.extraFees} />
              </div>
            </div>
          </div>
        }
        admission={<Blocks blocks={f.admission} />}
        outlets={<Blocks blocks={f.outlets} />}
      />

      <section className="mx-auto max-w-[1140px] px-4 pb-14">
        <Title>{T('Programmes de formation')}</Title>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((o) => (
            <FormationCard key={o.slug} f={o} />
          ))}
        </div>
      </section>
    </>
  );
}

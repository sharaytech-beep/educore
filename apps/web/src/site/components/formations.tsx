/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, BookOpen, Clock, FileText, GraduationCap, Users } from 'lucide-react';
import Link from 'next/link';
import { FORMATIONS } from '../content/formations';
import { FORMATION_PHOTOS, SITE, img, photo } from '../content/site';
import type { Block, Formation } from '../content/types';
import { Html, Title } from './chrome';
import { FormationTabs } from './formation-tabs';
import { FormationsCatalog, type CatalogItem } from './formations-catalog';
import { translateFee } from '../i18n/dict';
import { getDict } from '../i18n/server';
import { monthlyFee } from './format';
import { SiteHero } from './site-hero';

/** Carte de formation : photo, sigle, durée, « 40 Cours », intitulé, option et lien vers la fiche. */
export function FormationCard({ f }: { f: Formation }) {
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
          <p className="font-[Arial,Helvetica,sans-serif] text-[30px] font-bold whitespace-nowrap">
            {f.code}
          </p>
          <div className="flex gap-1 text-[14px] font-bold whitespace-nowrap">
            <span className="px-2.5 py-0.5" style={{ backgroundColor: f.color }}>
              {f.years}
            </span>
            <span className="px-2.5 py-0.5" style={{ backgroundColor: `${f.color}99` }}>
              40 Cours
            </span>
          </div>
        </div>
        <p className="mt-2 text-[17px] leading-tight">{f.name}</p>
        {f.option && <p className="mt-1 text-[15px] font-semibold text-[#22A33A]">{f.option}</p>}
        <p className="mt-5 flex items-center gap-12 text-[15px] font-bold">
          Consulter les détails <ArrowRight className="size-7 stroke-[1.5] text-[#22A33A]" />
        </p>
      </div>
    </Link>
  );
}

export async function FormationsPage() {
  const { lang, t } = await getDict();
  const items: CatalogItem[] = FORMATIONS.map((f) => ({
    slug: f.slug,
    code: f.code.replace(/\s+/g, ''),
    title: f.name,
    option: f.option,
    kind: f.kind,
    level: f.kind === 'professionnel' ? t.formations.professionalLevel : f.name.split(' ')[0]!,
    years: f.years,
    image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
    monthly: monthlyFee(f.fees),
  }));
  return (
    <>
      <SiteHero
        title={t.formations.title}
        crumb={t.formations.crumb}
        subtitle={t.formations.subtitle}
        image={photo('formation-infirmier')}
        alt=""
      />
      <section className="mx-auto max-w-[1200px] px-5 pt-10 pb-6" lang={lang}>
        <FormationsCatalog items={items} />
      </section>

      <section className="mx-auto max-w-[1200px] space-y-6 px-5 py-10">
        <div className="relative grid overflow-hidden rounded-2xl bg-gradient-to-r from-[#F1E8FD] to-[#FBF8FF] md:grid-cols-[1fr_340px]">
          <div className="flex items-center gap-6 p-7">
            <BookOpen className="size-12 shrink-0 text-[#561C96]" strokeWidth={1.4} />
            <div className="md:border-l md:border-[#DCCBF7] md:pl-6">
              <h2 className="font-[family-name:var(--font-poppins)] text-[24px] font-bold text-[#561C96]">
                {t.formations.continuing}
              </h2>
              <Link
                href="/formations-continues"
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#22A33A] px-5 py-2.5 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white hover:bg-[#18862F]"
              >
                {t.formations.more} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
          <img
            src={photo('campus-tp-soins')}
            alt=""
            loading="lazy"
            className="h-44 w-full object-cover md:h-full md:[clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)]"
          />
        </div>

        <div className="relative grid overflow-hidden rounded-2xl bg-gradient-to-r from-[#561C96] to-[#3B0F73] text-white md:grid-cols-[1fr_320px]">
          <div className="flex flex-wrap items-center gap-6 p-7">
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15">
              <GraduationCap className="size-8" />
            </span>
            <div className="min-w-0 flex-1 md:border-l md:border-white/25 md:pl-6">
              <h2 className="font-[family-name:var(--font-poppins)] text-[24px] font-bold">
                {t.formations.applyTitle}
              </h2>
              <p className="mt-1 text-[15px] text-white/85">{t.menu.ctaTitle}</p>
            </div>
            <Link
              href="/admission"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-[#561C96] hover:bg-[#22A33A] hover:text-white"
            >
              {t.formations.applyButton} <ArrowRight className="size-4" />
            </Link>
          </div>
          <img
            src={photo('admission-diplomee')}
            alt=""
            loading="lazy"
            className="h-44 w-full object-cover object-top md:h-full md:[clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)]"
          />
        </div>
      </section>
    </>
  );
}

/** Blocs de texte d'une fiche : titres violets, paragraphes justifiés, listes à puces. */
export function Blocks({ blocks }: { blocks: Block[] }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = (key: number) => {
    if (list.length) {
      out.push(
        <ul key={`ul-${key}`} className="my-3 list-disc space-y-1.5 pl-6">
          {list.map((h, i) => (
            <li key={i}>
              <Html html={h} />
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
          className="mt-8 mb-4 font-[Arial,Helvetica,sans-serif] text-[32px] font-bold text-[#561C96] first:mt-0"
        >
          {b.text}
        </h3>,
      );
    else if (b.t === 'eyebrow')
      out.push(
        <p key={i} className="mt-8 text-[15px] font-semibold tracking-[4px] text-[#2A0B52]">
          {b.text}
        </p>,
      );
    else if (b.t === 'p')
      out.push(
        <p key={i} className="mb-3 text-justify">
          <Html html={b.html} />
        </p>,
      );
    else out.push(<img key={i} src={img(b.src)} alt="" className="my-6 w-full object-cover" />);
  });
  flush(blocks.length);
  return <div className="text-[16px] leading-6 text-[#7a7a7a]">{out}</div>;
}

const INFO_ICONS = [FileText, BookOpen, Clock, Users];

export async function FormationPage({ f }: { f: Formation }) {
  const { lang, t } = await getDict();
  const others = FORMATIONS.filter((x) => x.slug !== f.slug).slice(0, 4);
  return (
    <>
      <SiteHero
        title={`${f.name}${f.option ? ` – ${f.option}` : ''}`}
        crumbs={[
          { label: t.formations.crumb, href: '/formations' },
          { label: f.code.replace(/\s+/g, '') },
        ]}
        image={f.banner ? img(f.banner) : (FORMATION_PHOTOS[f.slug] ?? img(f.card))}
        alt=""
        eyebrow={
          <span className="inline-flex items-center gap-2 rounded-full bg-[#22A33A] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[14px] font-bold tracking-wide text-white shadow-[0_8px_20px_rgba(34,163,58,0.4)]">
            {f.code.replace(/\s+/g, '')}
          </span>
        }
        subtitle={
          <ul className="flex flex-wrap gap-2.5">
            <li className="rounded-full bg-white/12 px-3.5 py-1.5 text-[14px] ring-1 ring-white/20 backdrop-blur">
              {t.fee.duration} : <b className="font-semibold">{f.years}</b>
            </li>
            {f.fees.slice(0, 2).map((raw) => {
              const fee = translateFee(t, raw);
              return (
                <li
                  key={raw.label}
                  className="rounded-full bg-white/12 px-3.5 py-1.5 text-[14px] ring-1 ring-white/20 backdrop-blur"
                >
                  {fee.label} : <b className="font-semibold text-[#9BF292]">{fee.value}</b>
                </li>
              );
            })}
          </ul>
        }
        aside={
          <img
            src={SITE.badge}
            alt="Habilitation de l'ANAQ-Sup"
            className="h-[170px] w-auto drop-shadow-[0_18px_40px_rgba(20,4,45,0.6)]"
          />
        }
      />

      <section className="mx-auto grid max-w-[1140px] gap-6 px-4 py-5 sm:grid-cols-2 lg:grid-cols-4">
        {f.info.map((i, k) => {
          const Icon = INFO_ICONS[k] ?? FileText;
          return (
            <div key={i.label} className="flex items-center gap-3">
              <span className="grid size-[68px] shrink-0 place-items-center rounded-full bg-[#E6E6E6]">
                <Icon className="size-8 stroke-[1.2] text-[#561C96]" />
              </span>
              <div>
                <p className="text-[18px] font-medium text-[#333]">{i.label}</p>
                <p className="text-[16px] text-[#999]">{i.value}</p>
              </div>
            </div>
          );
        })}
      </section>

      {lang !== 'fr' && (
        <p className="mx-auto mb-2 max-w-[1140px] px-4">
          <span className="inline-flex rounded-full bg-[#F1E8FD] px-4 py-1.5 text-[13.5px] font-medium text-[#561C96]">
            {t.lang.partial}
          </span>
        </p>
      )}

      <FormationTabs
        presentation={
          <div className="grid gap-10 md:grid-cols-[1.55fr_1fr]">
            <div className="md:border-r md:border-[#999] md:pr-12">
              <Blocks blocks={f.presentation} />
              <div className="mt-10 flex flex-wrap gap-1">
                <Link
                  href="/admission"
                  className="grid min-h-[60px] w-[214px] place-items-center bg-[#22A33A] text-[14px] font-bold text-white hover:bg-[#561C96]"
                >
                  S’inscrire
                </Link>
                {f.brochure && (
                  <a
                    href={f.brochure}
                    className="grid min-h-[80px] w-[214px] place-items-center bg-[#561C96] px-4 text-center text-[14px] font-bold text-white hover:bg-[#22A33A]"
                  >
                    Télécharger la brochure {f.code.replace(/ /g, '')}
                  </a>
                )}
              </div>
            </div>
            <div>
              <h3 className="font-[Arial,Helvetica,sans-serif] text-[32px] font-bold text-[#561C96]">
                Frais scolaires
              </h3>
              <ul className="mt-4 space-y-4 text-[15px] font-medium text-[#2A0B52]">
                {f.fees.map((fee) => (
                  <li key={fee.label}>
                    {fee.label} : <span className="font-bold text-[#22A33A]">{fee.value}</span>
                  </li>
                ))}
              </ul>
              <h3 className="mt-10 font-[Arial,Helvetica,sans-serif] text-[32px] font-bold text-[#561C96]">
                Frais extra-scolaires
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
        <Title>Programmes de formation</Title>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((o) => (
            <FormationCard key={o.slug} f={o} />
          ))}
        </div>
      </section>
    </>
  );
}

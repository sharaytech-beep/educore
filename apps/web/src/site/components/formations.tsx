/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import {
  ArrowRight,
  BookOpen,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { FORMATIONS } from '../content/formations';
import { FORMATION_PHOTOS, SITE, img, photo } from '../content/site';
import type { Block, Formation } from '../content/types';
import { Html, Title } from './chrome';
import { formationCardData } from './formation-card-data';
import { FormationTabs } from './formation-tabs';
import { FormationTile } from './home-formations';
import { FormationsCatalog, type CatalogItem } from './formations-catalog';
import { translateFee } from '../i18n/dict';
import { getDict } from '../i18n/server';
import { monthlyFee } from './format';
import { SiteHero } from './site-hero';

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
        <div className="relative grid overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-gradient-to-r from-[#F4EEFD] to-[#FBF8FF] md:grid-cols-[1fr_340px]">
          <div className="flex items-center gap-6 p-7">
            <BookOpen className="size-12 shrink-0 text-[#710B83]" strokeWidth={1.4} />
            <div className="md:border-l md:border-[#E4D5F5] md:pl-6">
              <h2 className="font-[family-name:var(--font-poppins)] text-[24px] font-bold text-[#710B83]">
                {t.formations.continuing}
              </h2>
              <Link
                href="/formations-continues"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-6 py-3 font-extrabold font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white hover:bg-[#278500]"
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

        <div className="relative grid overflow-hidden rounded-2xl bg-gradient-to-r from-[#710B83] to-[#4C075D] text-white md:grid-cols-[1fr_320px]">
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
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-extrabold font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-[#710B83] hover:bg-[#36A900] hover:text-white"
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
        <ul
          key={`ul-${key}`}
          className="my-4 space-y-2 pl-1 [&>li]:relative [&>li]:pl-6 [&>li]:before:absolute [&>li]:before:top-[0.7em] [&>li]:before:left-0 [&>li]:before:size-2 [&>li]:before:rounded-full [&>li]:before:bg-[#36A900]"
        >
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
          className="mt-10 mb-4 font-[family-name:var(--font-poppins)] text-[24px] leading-tight font-extrabold text-[#4C075D] first:mt-0"
        >
          {b.text}
        </h3>,
      );
    else if (b.t === 'eyebrow')
      out.push(
        <p
          key={i}
          className="mt-8 font-[family-name:var(--font-poppins)] text-[13px] font-extrabold tracking-[0.18em] text-[#36A900] uppercase"
        >
          {b.text}
        </p>,
      );
    else if (b.t === 'p')
      out.push(
        <p key={i} className="mb-3 text-justify">
          <Html html={b.html} />
        </p>,
      );
    else
      out.push(
        <img key={i} src={img(b.src)} alt="" className="my-6 w-full rounded-[20px] object-cover" />,
      );
  });
  flush(blocks.length);
  return <div className="text-[16px] leading-7 text-[#5F5866]">{out}</div>;
}

const INFO_ICONS = [FileText, BookOpen, Clock, Users];

export async function FormationPage({ f }: { f: Formation }) {
  const { lang, t } = await getDict();
  const code = f.code.replace(/\s+/g, '');
  const others = FORMATIONS.filter((x) => x.slug !== f.slug)
    .sort((x, y) => Number(y.kind === f.kind) - Number(x.kind === f.kind))
    .slice(0, 4)
    .map((x) => formationCardData(x, t));
  const fees = f.fees.map((raw) => translateFee(t, raw));
  return (
    <>
      <SiteHero
        title={`${f.name}${f.option ? ` – ${f.option}` : ''}`}
        crumbs={[{ label: t.formations.crumb, href: '/formations' }, { label: code }]}
        image={f.banner ? img(f.banner) : (FORMATION_PHOTOS[f.slug] ?? img(f.card))}
        alt=""
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#36A900] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold tracking-wide text-white shadow-[0_8px_20px_rgba(54,169,0,0.28)]">
              {code}
            </span>
            <span className="rounded-full bg-[#F4EEFD] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[13.5px] font-bold text-[#710B83]">
              {f.kind === 'universitaire' ? t.formations.university : t.formations.professional}
            </span>
          </span>
        }
        subtitle={
          <ul className="flex flex-wrap gap-2.5 text-[14px]">
            <li className="rounded-full border border-[#EEE9F1] bg-white px-3.5 py-1.5 shadow-[0_4px_12px_rgba(44,22,48,0.04)]">
              {t.fee.duration} : <b className="font-bold text-[#4C075D]">{f.years}</b>
            </li>
            {fees.slice(0, 2).map((fee) => (
              <li
                key={fee.label}
                className="rounded-full border border-[#EEE9F1] bg-white px-3.5 py-1.5 shadow-[0_4px_12px_rgba(44,22,48,0.04)]"
              >
                {fee.label} : <b className="font-bold text-[#278500]">{fee.value}</b>
              </li>
            ))}
          </ul>
        }
        aside={
          <img src={SITE.badge} alt="Habilitation de l'ANAQ-Sup" className="h-[92px] w-auto" />
        }
      >
        <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {f.info.map((i, k) => {
            const Icon = INFO_ICONS[k] ?? FileText;
            return (
              <li
                key={i.label}
                className="flex items-center gap-4 rounded-[20px] border border-[#EEE9F1] bg-white p-4 shadow-[0_10px_28px_rgba(37,19,45,0.07)]"
              >
                <span
                  className={`grid size-[52px] shrink-0 place-items-center rounded-2xl ${k % 2 ? 'bg-[#EEF9E6] text-[#278500]' : 'bg-[#F4EEFD] text-[#710B83]'}`}
                >
                  <Icon className="size-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#69636E]">{i.label}</p>
                  <p className="font-[family-name:var(--font-poppins)] text-[16px] leading-snug font-extrabold text-[#4C075D]">
                    {i.value}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </SiteHero>

      <section className="mx-auto grid max-w-[1200px] gap-10 px-5 pt-12 pb-16 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          {lang !== 'fr' && (
            <p className="mb-6">
              <span className="inline-flex rounded-full bg-[#F4EEFD] px-4 py-1.5 text-[13.5px] font-semibold text-[#710B83]">
                {t.lang.partial}
              </span>
            </p>
          )}
          <FormationTabs
            presentation={<Blocks blocks={f.presentation} />}
            admission={<Blocks blocks={f.admission} />}
            outlets={<Blocks blocks={f.outlets} />}
          />
        </div>

        {/* Frais et inscription, toujours visibles */}
        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="relative overflow-hidden rounded-[24px] border border-[#EEE9F1] bg-white shadow-[0_14px_36px_rgba(37,19,45,0.09)]">
            <div className="bg-gradient-to-br from-[#710B83] to-[#4C075D] px-6 py-5 text-white">
              <p className="flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[19px] font-extrabold">
                <Wallet className="size-5 text-[#8BDB4C]" /> {t.formations.fees}
              </p>
            </div>
            <ul className="divide-y divide-[#EEE9F1] px-6">
              {fees.map((fee) => (
                <li key={fee.label} className="flex items-baseline justify-between gap-4 py-3.5">
                  <span className="text-[14.5px] text-[#5F5866]">{fee.label}</span>
                  <span className="text-right font-[family-name:var(--font-poppins)] text-[15px] font-extrabold whitespace-nowrap text-[#278500]">
                    {fee.value}
                  </span>
                </li>
              ))}
            </ul>
            {f.extraFees.length > 0 && (
              <div className="mx-6 mb-2 rounded-2xl bg-[#FBF8FE] px-4 py-3">
                <p className="font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-[#4C075D]">
                  {t.formations.extraFees}
                </p>
                <div className="[&_div]:text-[14px] [&_div]:leading-6 [&_h3]:hidden [&_p]:mb-1 [&_p]:text-left">
                  <Blocks blocks={f.extraFees} />
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2.5 p-6 pt-4">
              <Link
                href="/admission"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-6 py-3.5 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)] transition hover:-translate-y-0.5 hover:from-[#710B83] hover:to-[#4C075D]"
              >
                {t.formations.enroll} <ArrowRight className="size-4" />
              </Link>
              {f.brochure && (
                <a
                  href={f.brochure}
                  className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#710B83] px-6 py-3 text-center font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-[#710B83] transition hover:bg-[#710B83] hover:text-white"
                >
                  <Download className="size-4 shrink-0" /> {t.formations.brochure(code)}
                </a>
              )}
            </div>
          </div>
        </aside>
      </section>

      <section className="bg-gradient-to-b from-white to-[#F6EFFC] pt-4 pb-20">
        <div className="mx-auto max-w-[1200px] px-5">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-[family-name:var(--font-poppins)] text-[13px] font-extrabold tracking-[0.18em] text-[#36A900] uppercase">
                {t.formations.others}
              </p>
              <Title className="mt-2">{t.formations.othersTitle}</Title>
            </div>
            <Link
              href="/formations"
              className="group inline-flex items-center gap-1.5 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-[#278500] hover:text-[#710B83]"
            >
              {t.home.formationsAll}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </Link>
          </div>
          <ul className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-4">
            {others.map((o, i) => (
              <li key={o.slug}>
                <FormationTile f={o} i={i} />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

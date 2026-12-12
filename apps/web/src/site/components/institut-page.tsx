/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  ArrowRight,
  Award,
  CircleCheck,
  Eye,
  HeartHandshake,
  Network,
  Quote,
  ShieldCheck,
  Target,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ABOUT, DIRECTOR_WORD, GOVERNANCE, MISSION, photo } from '../content/site';
import { Html } from './chrome';
import { SiteHero } from './site-hero';

/**
 * Page « L'Institut » : mise en page de la maquette validée par le client, contenus repris tels quels du site
 * (ABOUT, GOVERNANCE, DIRECTOR_WORD, MISSION). Rien n'est réécrit : on n'en montre parfois que la première phrase.
 */
const wrap = 'mx-auto max-w-[1200px] px-5';
const heading = 'font-[family-name:var(--font-poppins)]';
const display = 'font-[family-name:var(--font-display)]';

/** Noms en gras des organes (« <strong>…</strong> ») tirés des textes du site. */
const strongNames = (items: string[]) =>
  items.flatMap((t) => [...t.matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1]!));
const firstSentence = (t: string) => {
  const end = t.indexOf('. ');
  return end > 0 ? t.slice(0, end + 1) : t;
};

function SectionTitle({ children, serif }: { children: ReactNode; serif?: boolean }) {
  return (
    <h2
      className={`flex items-center gap-4 text-[28px] font-bold text-[#561C96] md:text-[32px] ${serif ? display : heading}`}
    >
      <span className="h-[4px] w-10 shrink-0 rounded-full bg-[#22A33A]" aria-hidden />
      {children}
    </h2>
  );
}

const VALUE_ICONS: LucideIcon[] = [Award, ShieldCheck, UsersRound, HeartHandshake];

export function AboutBlock() {
  return (
    <>
      {/* ─── Qui sommes-nous ─── */}
      <section
        className={`${wrap} grid gap-10 py-14 lg:grid-cols-[0.85fr_1.3fr_0.85fr] lg:items-start`}
      >
        <div className="relative">
          <img
            src={photo('institut-facade')}
            alt="Bâtiment de l’IUP-Santé"
            loading="lazy"
            className="aspect-[4/3] w-full rounded-2xl object-cover shadow-[0_14px_34px_rgba(42,11,82,0.15)]"
          />
          <span
            className="absolute -right-2 -bottom-2 size-16 rounded-br-2xl border-r-[6px] border-b-[6px] border-[#22A33A]"
            aria-hidden
          />
        </div>
        <div>
          <span className="block h-[4px] w-10 rounded-full bg-[#22A33A]" aria-hidden />
          <h2 className={`${display} mt-3 text-[32px] text-[#561C96]`}>Qui sommes-nous ?</h2>
          <p className="mt-4 text-[16px] leading-7 text-[#2A0B52]">{ABOUT.intro[0]}</p>
          <p className="mt-3 text-[15px] leading-7 text-[#54595F]">{ABOUT.experience}</p>
        </div>
        <aside className="rounded-2xl bg-white p-6 shadow-[0_12px_30px_rgba(42,11,82,0.1)] ring-1 ring-[#EFE6FB]">
          <p
            className={`${heading} flex items-center gap-2 text-[17px] font-semibold text-[#561C96]`}
          >
            <Award className="size-6 text-[#22A33A]" /> Autorisations officielles
          </p>
          <p className="mt-3 text-[13px] leading-5 text-[#54595F]">{ABOUT.intro[1]}</p>
          <ul className="mt-4 space-y-3">
            {ABOUT.decrees.map((d) => (
              <li key={d} className="flex gap-2.5 text-[13px] leading-5 text-[#2A0B52]">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-[#22A33A]" />
                {d.replace(/^-\s*/, '')}
              </li>
            ))}
          </ul>
        </aside>
      </section>
    </>
  );
}

export function GovernanceBlock() {
  const deliberative = strongNames(GOVERNANCE.deliberative.items);
  const executive = strongNames(GOVERNANCE.executive.items);
  return (
    <>
      {/* ─── Gouvernance ─── */}
      <section className="bg-gradient-to-r from-[#F7F2FE] to-[#FBF8FF] py-14">
        <div className={`${wrap} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center`}>
          <div>
            <SectionTitle>Notre gouvernance</SectionTitle>
            <p className="mt-5 text-[16px] leading-7 text-[#2A0B52]">{GOVERNANCE.intro[0]}</p>
            <p className="mt-3 text-[15px] leading-7 text-[#54595F]">{GOVERNANCE.intro[1]}</p>
            <Link
              href="/direction-gouvernance"
              className={`${heading} mt-6 inline-flex items-center gap-2 border-b-2 border-[#22A33A] pb-0.5 text-[14px] font-semibold text-[#2A0B52] hover:text-[#561C96]`}
            >
              Gouvernance en détail <ArrowRight className="size-4" />
            </Link>
          </div>
          <div>
            <div className="flex justify-center">
              <p
                className={`${heading} inline-flex items-center gap-3 rounded-full bg-[#561C96] px-6 py-3 text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(86,28,150,0.3)]`}
              >
                <Network className="size-5" /> Gouvernance de l’IUP-Santé
              </p>
            </div>
            <div className="mx-auto h-6 w-px bg-[#22A33A] max-md:hidden" aria-hidden />
            <div className="mx-auto h-px w-1/2 bg-[#22A33A] max-md:hidden" aria-hidden />
            <div className="grid gap-5 md:grid-cols-2 md:pt-6 max-md:mt-6">
              {(
                [
                  ['Organes délibérants', Users, deliberative, 'bg-[#E9F8E7]', 'text-[#18862F]'],
                  ['Organes exécutifs', Network, executive, 'bg-[#F1E8FD]', 'text-[#561C96]'],
                ] as const
              ).map(([title, Icon, names, tint, ink]) => (
                <div
                  key={title}
                  className="overflow-hidden rounded-2xl bg-white shadow-[0_12px_30px_rgba(42,11,82,0.1)]"
                >
                  <p
                    className={`${heading} flex items-center gap-2.5 px-5 py-3.5 text-[16px] font-semibold ${tint} ${ink}`}
                  >
                    <Icon className="size-5" /> {title}
                  </p>
                  <ul className="space-y-2 px-5 py-4">
                    {names.map((n) => (
                      <li key={n} className="flex gap-2.5 text-[14px] leading-5 text-[#2A0B52]">
                        <span
                          className={`mt-1.5 size-1.5 shrink-0 rounded-full ${title === 'Organes exécutifs' ? 'bg-[#561C96]' : 'bg-[#22A33A]'}`}
                        />
                        {n}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function TeamBlock() {
  return (
    <>
      {/* ─── Équipe de direction ─── */}
      <section className={`${wrap} py-14`}>
        <SectionTitle>L’équipe de direction</SectionTitle>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {GOVERNANCE.team.map((m) => (
            <li
              key={m.name}
              className="flex flex-col items-center rounded-2xl bg-white p-5 text-center shadow-[0_12px_30px_rgba(42,11,82,0.08)] ring-1 ring-[#F1EAFB]"
            >
              {m.photo ? (
                <img
                  src={m.photo}
                  alt={m.name}
                  loading="lazy"
                  className="size-24 rounded-full object-cover"
                />
              ) : (
                <span className="grid size-24 place-items-center rounded-full bg-[#F1E8FD] text-[#561C96]">
                  <UserRound className="size-12" />
                </span>
              )}
              <p
                className={`${heading} mt-4 text-[15px] leading-snug font-semibold text-[#561C96]`}
              >
                {m.name}
              </p>
              <p className="mt-3 rounded-lg bg-[#E9F8E7] px-3 py-2 text-[13px] leading-snug font-medium text-[#18862F]">
                {m.role}
              </p>
              <p className="mt-3 text-[12.5px] leading-5 text-[#7a7a7a]">{m.bio}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function DirectorBlock() {
  const director = GOVERNANCE.team[0];
  return (
    <>
      {/* ─── Mot du Directeur ─── */}
      <section className="bg-gradient-to-r from-[#F7F2FE] to-white py-14">
        <div className={`${wrap} grid items-center gap-10 md:grid-cols-[260px_1fr]`}>
          <div className="relative mx-auto w-full max-w-[260px]">
            <img
              src={director?.photo ?? DIRECTOR_WORD.photo}
              alt={director?.name ?? 'Le Directeur général'}
              loading="lazy"
              className="aspect-square w-full rounded-2xl object-cover shadow-[0_14px_34px_rgba(42,11,82,0.15)]"
            />
            <span
              className="absolute -bottom-3 -left-3 h-16 w-24 rounded-bl-2xl border-b-[6px] border-l-[6px] border-[#22A33A]"
              aria-hidden
            />
          </div>
          <div className="md:border-l md:border-[#DCCBF7] md:pl-10">
            <h2 className={`${display} text-[30px] text-[#561C96]`}>Le mot du Directeur</h2>
            <blockquote className="relative mt-5 pl-10">
              <Quote className="absolute top-0 left-0 size-7 fill-[#22A33A] text-[#22A33A]" />
              <p className="text-[17px] leading-8 text-[#2A0B52] italic">{DIRECTOR_WORD.quote}</p>
              <p className="mt-3 text-[15px] leading-7 text-[#54595F] italic">
                {DIRECTOR_WORD.handwritten}
              </p>
            </blockquote>
            {director && (
              <p className="mt-5 pl-10">
                <span className={`${heading} block text-[15px] font-semibold text-[#561C96]`}>
                  {director.name}
                </span>
                <span className="text-[14px] text-[#54595F]">{director.role}</span>
              </p>
            )}
            <Link
              href="/mot-du-directeur"
              className={`${heading} mt-6 ml-10 inline-flex items-center gap-2 border-b-2 border-[#22A33A] pb-0.5 text-[14px] font-semibold text-[#2A0B52] hover:text-[#561C96]`}
            >
              Lire le mot du Directeur <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function MissionVisionBlock() {
  return (
    <>
      {/* ─── Mission et vision ─── */}
      <section className={`${wrap} grid gap-6 pt-14 md:grid-cols-2`}>
        <div className="flex gap-5 rounded-2xl bg-gradient-to-br from-[#561C96] to-[#3B0F73] p-7 text-white shadow-[0_14px_34px_rgba(86,28,150,0.3)]">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/15">
            <Target className="size-8" />
          </span>
          <div>
            <h2 className={`${heading} text-[24px] font-bold`}>Notre mission</h2>
            <p className="mt-2 text-[15px] leading-7 text-white/90">{MISSION.mission.quote}</p>
          </div>
        </div>
        <div className="flex gap-5 rounded-2xl bg-gradient-to-br from-[#E9F8E7] to-[#F4FCF3] p-7 shadow-[0_14px_34px_rgba(34,163,58,0.12)]">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#22A33A] text-white">
            <Eye className="size-8" />
          </span>
          <div>
            <h2 className={`${heading} text-[24px] font-bold text-[#18862F]`}>Notre vision</h2>
            <p className="mt-2 text-[15px] leading-7 text-[#2A0B52]">{MISSION.vision.quote}</p>
          </div>
        </div>
      </section>
    </>
  );
}

export function ValuesBlock() {
  return (
    <>
      {/* ─── Valeurs ─── */}
      <section className={`${wrap} py-14`}>
        <SectionTitle>Nos valeurs</SectionTitle>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MISSION.values.items.map((v, i) => {
            const Icon = VALUE_ICONS[i] ?? Award;
            return (
              <li
                key={v.name}
                className="flex gap-4 rounded-2xl bg-white p-5 shadow-[0_12px_30px_rgba(42,11,82,0.08)] ring-1 ring-[#F1EAFB]"
              >
                <Icon className="size-9 shrink-0 text-[#561C96]" strokeWidth={1.5} />
                <div>
                  <p className={`${heading} text-[17px] font-bold text-[#561C96]`}>{v.name}</p>
                  <p className="mt-2 text-[13.5px] leading-6 text-[#54595F]">
                    {firstSentence(v.text[0] ?? '')}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-8 text-center">
          <Link
            href="/mission-vision-valeurs"
            className={`${heading} inline-flex items-center gap-2 rounded-full border-2 border-[#22A33A] px-6 py-3 text-[14px] font-semibold text-[#18862F] transition hover:bg-[#22A33A] hover:text-white`}
          >
            Mission, vision et valeurs en détail <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </>
  );
}

/** Gouvernance en détail : rôle de chaque organe (textes complets du site). */
export function GovernanceDetailBlock() {
  return (
    <section className={`${wrap} grid gap-6 py-14 md:grid-cols-2`}>
      {(
        [
          ['Organes délibérants', Users, GOVERNANCE.deliberative, 'bg-[#E9F8E7] text-[#18862F]'],
          ['Organes exécutifs', Network, GOVERNANCE.executive, 'bg-[#F1E8FD] text-[#561C96]'],
        ] as const
      ).map(([title, Icon, block, tint]) => (
        <div
          key={title}
          className="overflow-hidden rounded-2xl bg-white shadow-[0_12px_30px_rgba(42,11,82,0.1)] ring-1 ring-[#F1EAFB]"
        >
          <p
            className={`${heading} flex items-center gap-2.5 px-6 py-4 text-[18px] font-semibold ${tint}`}
          >
            <Icon className="size-5" /> {title}
          </p>
          <div className="space-y-4 px-6 py-5 text-[15px] leading-7 text-[#54595F]">
            <p>{block.intro}</p>
            {block.items.map((t) => (
              <p key={t} className="[&_strong]:font-semibold [&_strong]:text-[#561C96]">
                <Html html={t} />
              </p>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

/** Valeurs en détail : définition et engagement de l'institut (textes complets du site). */
export function ValuesDetailBlock() {
  return (
    <section className={`${wrap} py-14`}>
      <SectionTitle>Nos valeurs</SectionTitle>
      <p className="mt-4 text-[17px] font-medium text-[#2A0B52]">{MISSION.values.title}</p>
      <ul className="mt-8 grid gap-6 md:grid-cols-2">
        {MISSION.values.items.map((v, i) => {
          const Icon = VALUE_ICONS[i] ?? Award;
          return (
            <li
              key={v.name}
              className="flex gap-5 rounded-2xl bg-white p-6 shadow-[0_12px_30px_rgba(42,11,82,0.08)] ring-1 ring-[#F1EAFB]"
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#F1E8FD] text-[#561C96]">
                <Icon className="size-7" strokeWidth={1.6} />
              </span>
              <div className="space-y-2 text-[14.5px] leading-7 text-[#54595F]">
                <p className={`${heading} text-[19px] font-bold text-[#561C96]`}>{v.name}</p>
                {v.text.map((t) => (
                  <p key={t}>{t}</p>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function InstitutPage() {
  return (
    <>
      <SiteHero
        title="L’Institut"
        crumb="Institut"
        subtitle={ABOUT.intro[0]}
        image={photo('institut-promotion')}
        alt="Une promotion d’étudiantes et d’étudiants de l’IUP-Santé"
      />

      <AboutBlock />
      <GovernanceBlock />
      <TeamBlock />
      <DirectorBlock />
      <MissionVisionBlock />
      <ValuesBlock />
    </>
  );
}

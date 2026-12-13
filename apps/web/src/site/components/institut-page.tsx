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
import { ABOUT, DIRECTOR_WORD, GOVERNANCE, MISSION, SITE, photo } from '../content/site';
import { getDict } from '../i18n/server';
import { Html } from './chrome';
import { SiteHero } from './site-hero';

/**
 * Page « L'Institut » : mise en page de la maquette validée par le client, contenus repris tels quels du site
 * (ABOUT, GOVERNANCE, DIRECTOR_WORD, MISSION). Rien n'est réécrit : on n'en montre parfois que la première phrase.
 */
const wrap = 'mx-auto max-w-[1200px] px-5';
const heading = 'font-[family-name:var(--font-poppins)]';

/** Noms en gras des organes (« <strong>…</strong> ») tirés des textes du site. */
const strongNames = (items: string[]) =>
  items.flatMap((t) => [...t.matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1]!));
const firstSentence = (t: string) => {
  const end = t.indexOf('. ');
  return end > 0 ? t.slice(0, end + 1) : t;
};

function SectionTitle({ children, eyebrow }: { children: ReactNode; eyebrow?: string }) {
  return (
    <div>
      {eyebrow && (
        <p
          className={`${heading} flex items-center gap-2 text-[13px] font-extrabold tracking-[0.18em] text-[#36A900] uppercase`}
        >
          <span className="h-[3px] w-6 rounded-full bg-[#36A900]" aria-hidden />
          {eyebrow}
        </p>
      )}
      <h2
        className={`${heading} mt-2 text-[28px] leading-tight font-extrabold tracking-[-0.01em] text-[#4C075D] md:text-[34px]`}
      >
        {children}
      </h2>
    </div>
  );
}

const VALUE_ICONS: LucideIcon[] = [Award, ShieldCheck, UsersRound, HeartHandshake];

export function AboutBlock() {
  return (
    <>
      {/* ─── Qui sommes-nous ─── */}
      <section
        id="qui-sommes-nous"
        className={`scroll-mt-28 ${wrap} grid gap-10 py-14 lg:grid-cols-[0.85fr_1.3fr_0.85fr] lg:items-start`}
      >
        <div className="relative mx-3 mt-3 lg:mx-0">
          <span
            className="absolute -top-3 -left-3 size-24 rotate-6 rounded-[22px] bg-[#36A900]"
            aria-hidden
          />
          <span
            className="absolute -right-3 -bottom-3 size-28 -rotate-6 rounded-[26px] bg-[#710B83]"
            aria-hidden
          />
          <img
            src={photo('institut-facade')}
            alt="Bâtiment de l’IUP-Santé"
            loading="lazy"
            className="relative aspect-[4/3] w-full rounded-[24px] border-[6px] border-white object-cover shadow-[0_18px_40px_rgba(37,19,45,0.16)]"
          />
        </div>
        <div>
          <SectionTitle eyebrow="L’IUP-Santé">Qui sommes-nous ?</SectionTitle>
          <p className="mt-5 text-[16px] leading-7 font-medium text-[#21172B]">{ABOUT.intro[0]}</p>
          <p className="mt-3 text-[15px] leading-7 text-[#5F5866]">{ABOUT.experience}</p>
        </div>
        <aside className="rounded-[22px] border border-[#EEE9F1] bg-white p-6 shadow-[0_10px_28px_rgba(37,19,45,0.07)]">
          <p
            className={`${heading} flex items-center gap-2 text-[17px] font-extrabold text-[#710B83]`}
          >
            <span className="grid size-10 place-items-center rounded-xl bg-[#F4EEFD] text-[#710B83]">
              <Award className="size-5" />
            </span>
            Autorisations officielles
          </p>
          <p className="mt-3 text-[13px] leading-5 text-[#5F5866]">{ABOUT.intro[1]}</p>
          <ul className="mt-4 space-y-3">
            {ABOUT.decrees.map((d) => (
              <li key={d} className="flex gap-2.5 text-[13px] leading-5 text-[#21172B]">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-[#36A900]" />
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
      <section
        id="gouvernance"
        className="scroll-mt-28 bg-gradient-to-r from-[#F8F3FD] to-[#FBF8FF] py-14"
      >
        <div className={`${wrap} grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center`}>
          <div>
            <SectionTitle eyebrow="Organisation">Notre gouvernance</SectionTitle>
            <p className="mt-5 text-[16px] leading-7 text-[#21172B]">{GOVERNANCE.intro[0]}</p>
            <p className="mt-3 text-[15px] leading-7 text-[#5F5866]">{GOVERNANCE.intro[1]}</p>
            <Link
              href="/direction-gouvernance"
              className={`${heading} mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-6 py-3 text-[14px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)] transition hover:-translate-y-0.5 hover:from-[#710B83] hover:to-[#4C075D]`}
            >
              Gouvernance en détail <ArrowRight className="size-4" />
            </Link>
          </div>
          <div>
            <div className="flex justify-center">
              <p
                className={`${heading} inline-flex items-center gap-3 rounded-full bg-[#710B83] px-6 py-3 text-[15px] font-extrabold text-white shadow-[0_10px_24px_rgba(86,28,150,0.3)]`}
              >
                <Network className="size-5" /> Gouvernance de l’IUP-Santé
              </p>
            </div>
            <div className="mx-auto h-6 w-px bg-[#36A900] max-md:hidden" aria-hidden />
            <div className="mx-auto h-px w-1/2 bg-[#36A900] max-md:hidden" aria-hidden />
            <div className="grid gap-5 md:grid-cols-2 md:pt-6 max-md:mt-6">
              {(
                [
                  ['Organes délibérants', Users, deliberative, 'bg-[#EEF9E6]', 'text-[#278500]'],
                  ['Organes exécutifs', Network, executive, 'bg-[#F4EEFD]', 'text-[#710B83]'],
                ] as const
              ).map(([title, Icon, names, tint, ink]) => (
                <div
                  key={title}
                  className="overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)]"
                >
                  <p
                    className={`${heading} flex items-center gap-2.5 px-5 py-3.5 text-[16px] font-extrabold ${tint} ${ink}`}
                  >
                    <Icon className="size-5" /> {title}
                  </p>
                  <ul className="space-y-2 px-5 py-4">
                    {names.map((n) => (
                      <li key={n} className="flex gap-2.5 text-[14px] leading-5 text-[#21172B]">
                        <span
                          className={`mt-1.5 size-1.5 shrink-0 rounded-full ${title === 'Organes exécutifs' ? 'bg-[#710B83]' : 'bg-[#36A900]'}`}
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
      <section id="direction" className={`scroll-mt-28 ${wrap} py-14`}>
        <SectionTitle eyebrow="Direction">L’équipe de direction</SectionTitle>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {GOVERNANCE.team.map((m) => (
            <li
              key={m.name}
              className="flex flex-col items-center rounded-2xl bg-white p-5 text-center shadow-[0_12px_30px_rgba(42,11,82,0.08)] border border-[#EEE9F1]"
            >
              {m.photo ? (
                <img
                  src={m.photo}
                  alt={m.name}
                  loading="lazy"
                  className="size-24 rounded-full object-cover"
                />
              ) : (
                <span className="grid size-24 place-items-center rounded-full bg-[#F4EEFD] text-[#710B83]">
                  <UserRound className="size-12" />
                </span>
              )}
              <p
                className={`${heading} mt-4 text-[15px] leading-snug font-extrabold text-[#710B83]`}
              >
                {m.name}
              </p>
              <p className="mt-3 rounded-lg bg-[#EEF9E6] px-3 py-2 text-[13px] leading-snug font-medium text-[#278500]">
                {m.role}
              </p>
              <p className="mt-3 text-[12.5px] leading-5 text-[#69636E]">{m.bio}</p>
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
      <section
        id="mot-du-directeur"
        className="scroll-mt-28 bg-gradient-to-r from-[#F8F3FD] to-white py-14"
      >
        <div className={`${wrap} grid items-center gap-10 md:grid-cols-[260px_1fr]`}>
          <div className="relative mx-auto w-full max-w-[260px]">
            <img
              src={director?.photo ?? DIRECTOR_WORD.photo}
              alt={director?.name ?? 'Le Directeur général'}
              loading="lazy"
              className="aspect-square w-full rounded-2xl object-cover shadow-[0_14px_34px_rgba(42,11,82,0.15)]"
            />
            <span
              className="absolute -bottom-3 -left-3 h-16 w-24 rounded-bl-2xl border-b-[6px] border-l-[6px] border-[#36A900]"
              aria-hidden
            />
          </div>
          <div>
            <SectionTitle eyebrow="Direction">Le mot du Directeur</SectionTitle>
            <blockquote className="relative mt-6 rounded-[22px] border border-[#EEE9F1] bg-white py-6 pr-6 pl-16 shadow-[0_10px_28px_rgba(37,19,45,0.07)]">
              <Quote className="absolute top-6 left-6 size-7 fill-[#36A900] text-[#36A900]" />
              <p className="text-[17px] leading-8 text-[#21172B] italic">{DIRECTOR_WORD.quote}</p>
              <p className="mt-3 text-[15px] leading-7 text-[#5F5866] italic">
                {DIRECTOR_WORD.handwritten}
              </p>
            </blockquote>
            {director && (
              <p className="mt-5">
                <span className={`${heading} block text-[15px] font-extrabold text-[#710B83]`}>
                  {director.name}
                </span>
                <span className="text-[14px] text-[#5F5866]">{director.role}</span>
              </p>
            )}
            <Link
              href="/mot-du-directeur"
              className={`${heading} mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-6 py-3 text-[14px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)] transition hover:-translate-y-0.5 hover:from-[#710B83] hover:to-[#4C075D]`}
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
      <section id="valeurs" className={`scroll-mt-28 ${wrap} grid gap-6 pt-14 md:grid-cols-2`}>
        <div className="flex gap-5 rounded-2xl bg-gradient-to-br from-[#710B83] to-[#4C075D] p-7 text-white shadow-[0_14px_34px_rgba(86,28,150,0.3)]">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/15">
            <Target className="size-8" />
          </span>
          <div>
            <h2 className={`${heading} text-[24px] font-extrabold`}>Notre mission</h2>
            <p className="mt-2 text-[15px] leading-7 text-white/90">{MISSION.mission.quote}</p>
          </div>
        </div>
        <div className="flex gap-5 rounded-2xl bg-gradient-to-br from-[#EEF9E6] to-[#F7FCF3] p-7 shadow-[0_14px_34px_rgba(34,163,58,0.12)]">
          <span className="grid size-14 shrink-0 place-items-center rounded-full bg-[#36A900] text-white">
            <Eye className="size-8" />
          </span>
          <div>
            <h2 className={`${heading} text-[24px] font-extrabold text-[#278500]`}>Notre vision</h2>
            <p className="mt-2 text-[15px] leading-7 text-[#21172B]">{MISSION.vision.quote}</p>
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
        <SectionTitle eyebrow="Ce qui nous guide">Nos valeurs</SectionTitle>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {MISSION.values.items.map((v, i) => {
            const Icon = VALUE_ICONS[i] ?? Award;
            return (
              <li
                key={v.name}
                className="flex gap-4 rounded-2xl bg-white p-5 shadow-[0_12px_30px_rgba(42,11,82,0.08)] border border-[#EEE9F1]"
              >
                <Icon className="size-9 shrink-0 text-[#710B83]" strokeWidth={1.5} />
                <div>
                  <p className={`${heading} text-[17px] font-extrabold text-[#710B83]`}>{v.name}</p>
                  <p className="mt-2 text-[13.5px] leading-6 text-[#5F5866]">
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
            className={`${heading} inline-flex items-center gap-2 rounded-full border-2 border-[#36A900] px-6 py-3 text-[14px] font-extrabold text-[#278500] transition hover:bg-[#36A900] hover:text-white`}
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
          ['Organes délibérants', Users, GOVERNANCE.deliberative, 'bg-[#EEF9E6] text-[#278500]'],
          ['Organes exécutifs', Network, GOVERNANCE.executive, 'bg-[#F4EEFD] text-[#710B83]'],
        ] as const
      ).map(([title, Icon, block, tint]) => (
        <div
          key={title}
          className="overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)] border border-[#EEE9F1]"
        >
          <p
            className={`${heading} flex items-center gap-2.5 px-6 py-4 text-[18px] font-extrabold ${tint}`}
          >
            <Icon className="size-5" /> {title}
          </p>
          <div className="space-y-4 px-6 py-5 text-[15px] leading-7 text-[#5F5866]">
            <p>{block.intro}</p>
            {block.items.map((t) => (
              <p key={t} className="[&_strong]:font-semibold [&_strong]:text-[#710B83]">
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
      <SectionTitle eyebrow="Ce qui nous guide">Nos valeurs</SectionTitle>
      <p className="mt-4 text-[17px] font-medium text-[#21172B]">{MISSION.values.title}</p>
      <ul className="mt-8 grid gap-6 md:grid-cols-2">
        {MISSION.values.items.map((v, i) => {
          const Icon = VALUE_ICONS[i] ?? Award;
          return (
            <li
              key={v.name}
              className="flex gap-5 rounded-2xl bg-white p-6 shadow-[0_12px_30px_rgba(42,11,82,0.08)] border border-[#EEE9F1]"
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#F4EEFD] text-[#710B83]">
                <Icon className="size-7" strokeWidth={1.6} />
              </span>
              <div className="space-y-2 text-[14.5px] leading-7 text-[#5F5866]">
                <p className={`${heading} text-[19px] font-extrabold text-[#710B83]`}>{v.name}</p>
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

const SECTIONS: Array<[string, string]> = [
  ['#qui-sommes-nous', 'Qui sommes-nous ?'],
  ['#gouvernance', 'Gouvernance'],
  ['#direction', 'Équipe de direction'],
  ['#mot-du-directeur', 'Mot du Directeur'],
  ['#valeurs', 'Mission et valeurs'],
];

export async function InstitutPage() {
  const { t } = await getDict();
  return (
    <>
      <SiteHero
        title="L’Institut"
        crumb="Institut"
        subtitle={t.footer.tagline}
        image={photo('institut-promotion')}
        alt="Une promotion d’étudiantes et d’étudiants de l’IUP-Santé"
        aside={
          <img src={SITE.badge} alt="Habilitation de l'ANAQ-Sup" className="h-[92px] w-auto" />
        }
      >
        <nav
          aria-label="Sections de la page"
          className="flex gap-2 overflow-x-auto rounded-[22px] sm:flex-wrap sm:justify-center border border-[#EEE9F1] bg-white p-3 shadow-[0_10px_28px_rgba(37,19,45,0.07)]"
        >
          {SECTIONS.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className={`${heading} shrink-0 rounded-full px-5 py-2.5 text-[14px] font-extrabold whitespace-nowrap text-[#4C075D] transition hover:bg-[#F4EEFD] hover:text-[#710B83]`}
            >
              {label}
            </a>
          ))}
        </nav>
      </SiteHero>

      <AboutBlock />
      <GovernanceBlock />
      <TeamBlock />
      <DirectorBlock />
      <MissionVisionBlock />
      <ValuesBlock />
    </>
  );
}

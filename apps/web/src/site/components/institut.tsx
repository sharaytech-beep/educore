/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { CircleCheck, Quote, UserRound } from 'lucide-react';
import { ABOUT, DIRECTOR_WORD, GOVERNANCE, MISSION } from '../content/site';
import { Html, RotatingBadge, Title } from './chrome';
import { SectionTitle } from './section-title';

const p = 'text-justify text-[15px] leading-6 text-[#69636E]';

export function AboutSection() {
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <Title>Qui sommes-nous ?</Title>
          <div className="mt-5 space-y-1">
            {ABOUT.intro.map((t) => (
              <p key={t} className={p}>
                {t}
              </p>
            ))}
          </div>
          <div className="mt-5 space-y-1 text-[15px] leading-6 text-[#710B83] italic">
            {ABOUT.decrees.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        </div>
        <img src={ABOUT.image} alt="Les étudiants de l'IUP-Santé" className="w-full object-cover" />
      </div>
      <p className={`mt-8 ${p}`}>{ABOUT.experience}</p>
    </section>
  );
}

export function GovernanceSection({ withIntro }: { withIntro?: boolean }) {
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      {withIntro && (
        <div className="mb-12 space-y-3">
          {GOVERNANCE.intro.map((t) => (
            <p key={t} className={p}>
              {t}
            </p>
          ))}
        </div>
      )}
      <div className="grid gap-12 md:grid-cols-2">
        {[
          { title: '+ Les organes délibérants :', ...GOVERNANCE.deliberative },
          { title: '+ Les organes exécutifs :', ...GOVERNANCE.executive },
        ].map((col) => (
          <div key={col.title}>
            <h2 className="font-[family-name:var(--font-poppins)] text-[26px] text-[#710B83]">
              {col.title}
            </h2>
            <p className={`mt-5 ${p}`}>{col.intro}</p>
            <div className="mt-5 space-y-4">
              {col.items.map((t) => (
                <p key={t} className={`${p} [&_strong]:font-semibold [&_strong]:text-[#710B83]`}>
                  <Html html={t} />
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
      <h2 className="mt-14 font-[family-name:var(--font-poppins)] text-[26px] text-[#710B83]">
        + L’équipe de Direction :
      </h2>
      <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
        {GOVERNANCE.team.map((m, i) => (
          <div key={m.name} className="text-center">
            <div className="relative mx-auto size-[186px]">
              {m.photo ? (
                <img src={m.photo} alt={m.name} className="size-full rounded-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center rounded-full bg-[#C4C4C4]">
                  <UserRound className="size-28 fill-[#E6E6E6] stroke-0" />
                </div>
              )}
              {i === 0 && <RotatingBadge className="absolute -top-4 -right-6 size-[60px]" />}
            </div>
            <p className="mt-5 border-b border-[#36A900] pb-2 text-[14px] font-medium text-[#710B83]">
              {m.name}
            </p>
            <p className="mt-3 text-[14px] text-[#710B83]">{m.role}</p>
            <p className="mt-2 text-[12px] text-[#710B83] italic">{m.bio}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DirectorWordSection({ withPhoto }: { withPhoto?: boolean }) {
  const d = DIRECTOR_WORD;
  const prose =
    'space-y-4 text-[15.5px] leading-7 text-[#5F5866] [&_strong]:font-bold [&_strong]:text-[#4C075D]';
  return (
    <section className="bg-gradient-to-b from-white via-[#FBF8FE] to-[#F6EFFC] pt-14 pb-20">
      <div
        className={`mx-auto grid max-w-[1200px] gap-10 px-5 ${withPhoto ? 'lg:grid-cols-[320px_1fr]' : ''}`}
      >
        {withPhoto && (
          <aside className="lg:sticky lg:top-28 lg:self-start">
            <img
              src={d.photo}
              alt="M. Ibrahima COULIBALY"
              className="mx-auto w-full max-w-[320px] object-contain"
            />
            <div className="mt-8 rounded-[22px] border border-[#EEE9F1] bg-white p-5 text-center shadow-[0_10px_28px_rgba(37,19,45,0.07)]">
              <img
                src={d.signature}
                alt="Signature d'Ibrahima Coulibaly"
                className="mx-auto h-[80px] w-auto"
              />
              <p className="mt-2 font-[family-name:var(--font-poppins)] text-[12px] font-extrabold tracking-wide text-[#4C075D] uppercase">
                {d.signatureCaption}
              </p>
            </div>
          </aside>
        )}
        <article className="rounded-[26px] border border-[#EEE9F1] bg-white p-6 shadow-[0_14px_36px_rgba(37,19,45,0.08)] sm:p-10">
          <SectionTitle eyebrow="Direction générale">Mot du Directeur</SectionTitle>
          <blockquote className="relative mt-7 rounded-[20px] bg-gradient-to-br from-[#710B83] to-[#4C075D] py-6 pr-6 pl-16 text-white shadow-[0_14px_30px_rgba(113,11,131,0.25)]">
            <Quote className="absolute top-6 left-6 size-7 fill-[#8BDB4C] text-[#8BDB4C]" />
            <p className="font-[family-name:var(--font-poppins)] text-[19px] leading-snug font-extrabold">
              {d.quote}
            </p>
          </blockquote>
          <p className="mt-8 font-[family-name:var(--font-poppins)] text-[17px] font-extrabold text-[#278500]">
            {d.greeting}
          </p>
          <div className={`mt-4 ${prose}`}>
            {d.left.map((t) => (
              <p key={t}>
                <Html html={t} />
              </p>
            ))}
            <p>{d.commitment}</p>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {d.commitments.map((t) => (
              <li
                key={t}
                className="flex gap-3 rounded-2xl border border-[#EEE9F1] bg-[#FBF8FE] p-4 text-[14.5px] leading-6 text-[#5F5866] [&_strong]:font-bold [&_strong]:text-[#710B83]"
              >
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-[#36A900]" />
                <span>
                  <Html html={t} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-8 border-l-4 border-[#36A900] pl-4 font-[family-name:var(--font-poppins)] text-[16px] leading-7 font-extrabold text-[#4C075D] italic">
            {d.handwritten}
          </p>
          <div className={`mt-6 ${prose}`}>
            {d.right.map((t) => (
              <p key={t}>
                <Html html={t} />
              </p>
            ))}
          </div>
          <p className="mt-8 font-[family-name:var(--font-poppins)] text-[18px] font-extrabold text-[#36A900] uppercase">
            {d.closing}
          </p>
          {!withPhoto && (
            <div className="mt-4">
              <img
                src={d.signature}
                alt="Signature d'Ibrahima Coulibaly"
                className="h-[80px] w-auto"
              />
              <p className="text-[12px] font-bold tracking-wide text-[#4C075D] uppercase">
                {d.signatureCaption}
              </p>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}

export function MissionVisionSection() {
  const m = MISSION;
  return (
    <>
      <section className="mx-auto grid max-w-[1140px] items-center gap-10 px-4 py-12 md:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="border-b border-[#36A900] pb-2 font-[family-name:var(--font-poppins)] text-[28px] font-bold tracking-[3px] text-[#36A900]">
            Mission
          </h2>
          <p className="mt-4 text-[15px] text-[#333]">{m.mission.lead}</p>
          <p className="mt-4 text-[16px] leading-7 text-[#710B83]">{m.mission.quote}</p>
        </div>
        <div className="relative">
          <img
            src={m.mission.image}
            alt=""
            className="aspect-square w-full rounded-full object-cover"
          />
          <RotatingBadge className="absolute -top-2 -right-2 size-[70px]" />
        </div>
      </section>
      <section className="bg-[#F7F4FE]">
        <div className="mx-auto grid max-w-[1140px] items-center gap-10 px-4 py-12 md:grid-cols-[1fr_2fr]">
          <div className="relative">
            <img
              src={m.vision.image}
              alt=""
              className="aspect-square w-full rounded-full object-cover"
            />
            <RotatingBadge className="absolute -top-2 -right-2 size-[70px]" />
          </div>
          <div>
            <h2 className="border-b border-[#36A900] pb-2 font-[family-name:var(--font-poppins)] text-[28px] font-bold tracking-[3px] text-[#36A900]">
              Vision
            </h2>
            <p className="mt-4 text-[15px] text-[#333]">{m.vision.lead}</p>
            <p className="mt-4 text-[16px] leading-7 text-[#710B83]">{m.vision.quote}</p>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-[1140px] gap-10 px-4 py-12 md:grid-cols-2">
        <div>
          <h2 className="border-b border-[#710B83] pb-2 font-[family-name:var(--font-poppins)] text-[28px] font-bold tracking-[3px] text-[#36A900]">
            Valeurs
          </h2>
          <p className="mt-6 font-[family-name:var(--font-poppins)] text-[30px] leading-tight font-bold text-[#710B83]">
            {m.values.title}
          </p>
          <p className="mt-8 text-[15px] text-[#333]">{m.values.lead}</p>
          <Value v={m.values.items[0]!} />
        </div>
        <div>
          {m.values.items.slice(1).map((v) => (
            <Value key={v.name} v={v} />
          ))}
        </div>
      </section>
    </>
  );
}

function Value({ v }: { v: { name: string; text: string[] } }) {
  return (
    <div className="mt-6">
      <h3 className="text-[18px] font-bold text-[#36A900]">{v.name}</h3>
      <div className="mt-2 space-y-1">
        {v.text.map((t) => (
          <p key={t} className={p}>
            {t}
          </p>
        ))}
      </div>
    </div>
  );
}

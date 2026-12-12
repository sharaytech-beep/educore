/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { UserRound } from 'lucide-react';
import { ABOUT, DIRECTOR_WORD, GOVERNANCE, MISSION } from '../content/site';
import { Html, RotatingBadge, Title } from './chrome';

const p = 'text-justify text-[15px] leading-6 text-[#7a7a7a]';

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
          <div className="mt-5 space-y-1 text-[15px] leading-6 text-[#561C96] italic">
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
            <h2 className="font-[Arial,Helvetica,sans-serif] text-[26px] text-[#561C96]">
              {col.title}
            </h2>
            <p className={`mt-5 ${p}`}>{col.intro}</p>
            <div className="mt-5 space-y-4">
              {col.items.map((t) => (
                <p key={t} className={`${p} [&_strong]:font-semibold [&_strong]:text-[#561C96]`}>
                  <Html html={t} />
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
      <h2 className="mt-14 font-[Arial,Helvetica,sans-serif] text-[26px] text-[#561C96]">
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
            <p className="mt-5 border-b border-[#22A33A] pb-2 text-[14px] font-medium text-[#561C96]">
              {m.name}
            </p>
            <p className="mt-3 text-[14px] text-[#561C96]">{m.role}</p>
            <p className="mt-2 text-[12px] text-[#561C96] italic">{m.bio}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DirectorWordSection({ withPhoto }: { withPhoto?: boolean }) {
  const d = DIRECTOR_WORD;
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      <p className="text-center text-[22px] text-[#22A33A] italic">{d.quote}</p>
      <div className={`mt-8 grid gap-10 ${withPhoto ? 'md:grid-cols-[1fr_2fr]' : ''}`}>
        {withPhoto && (
          <img
            src={d.photo}
            alt="M. Ibrahima COULIBALY"
            className="w-full rounded-full object-cover"
          />
        )}
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <Title>Mot du Directeur</Title>
            <p className="mt-4 font-semibold text-[#22A33A]">{d.greeting}</p>
            <div className="mt-4 space-y-3">
              {d.left.map((t) => (
                <p key={t} className={`${p} [&_strong]:text-[#333]`}>
                  <Html html={t} />
                </p>
              ))}
            </div>
          </div>
          <div>
            <p className={p}>{d.commitment}</p>
            <ul className="mt-3 list-disc space-y-2 pl-6">
              {d.commitments.map((t) => (
                <li key={t} className={`${p} [&_strong]:text-[#561C96]`}>
                  <Html html={t} />
                </li>
              ))}
            </ul>
            <p className="mt-4 font-[Segoe_Print,'Comic_Sans_MS',cursive] text-[14px] leading-6 tracking-wide text-[#2A0B52] uppercase">
              {d.handwritten}
            </p>
            <div className="mt-4 space-y-3">
              {d.right.map((t) => (
                <p key={t} className={`${p} [&_strong]:text-[#333]`}>
                  <Html html={t} />
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-8 text-center font-[Segoe_Print,'Comic_Sans_MS',cursive] text-[18px] text-[#22A33A] uppercase">
        {d.closing}
      </p>
      <img
        src={d.signature}
        alt="Signature d'Ibrahima Coulibaly"
        className="mx-auto mt-4 h-[100px] w-auto"
      />
      <p className="text-center text-[12px] tracking-wide text-[#333] uppercase">
        {d.signatureCaption}
      </p>
    </section>
  );
}

export function MissionVisionSection() {
  const m = MISSION;
  return (
    <>
      <section className="mx-auto grid max-w-[1140px] items-center gap-10 px-4 py-12 md:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="border-b border-[#22A33A] pb-2 font-[Arial,Helvetica,sans-serif] text-[28px] font-bold tracking-[3px] text-[#22A33A]">
            Mission
          </h2>
          <p className="mt-4 text-[15px] text-[#333]">{m.mission.lead}</p>
          <p className="mt-4 text-[16px] leading-7 text-[#561C96]">{m.mission.quote}</p>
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
            <h2 className="border-b border-[#22A33A] pb-2 font-[Arial,Helvetica,sans-serif] text-[28px] font-bold tracking-[3px] text-[#22A33A]">
              Vision
            </h2>
            <p className="mt-4 text-[15px] text-[#333]">{m.vision.lead}</p>
            <p className="mt-4 text-[16px] leading-7 text-[#561C96]">{m.vision.quote}</p>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-[1140px] gap-10 px-4 py-12 md:grid-cols-2">
        <div>
          <h2 className="border-b border-[#561C96] pb-2 font-[Arial,Helvetica,sans-serif] text-[28px] font-bold tracking-[3px] text-[#22A33A]">
            Valeurs
          </h2>
          <p className="mt-6 font-[Arial,Helvetica,sans-serif] text-[30px] leading-tight font-bold text-[#561C96]">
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
      <h3 className="text-[18px] font-bold text-[#22A33A]">{v.name}</h3>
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

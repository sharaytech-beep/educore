/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { getT } from '../i18n/server';
import { UserRound } from 'lucide-react';
import { ABOUT, DIRECTOR_WORD, GOVERNANCE, MISSION } from '../content/site';
import { Html, RotatingBadge, Title } from './chrome';

const p = 'text-justify text-[15px] leading-[1.6] text-[#7a7a7a]';

export async function AboutSection() {
  const T = await getT();
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <Title>{T('Qui sommes-nous ?')}</Title>
          <div className="mt-5 space-y-1">
            {ABOUT.intro.map((t) => (
              <p key={t} className={p}>
                {T(t)}
              </p>
            ))}
          </div>
          <div className="mt-5 space-y-1 text-[15px] leading-[1.6] text-[#670CD7] italic">
            {ABOUT.decrees.map((t) => (
              <p key={t}>{T(t)}</p>
            ))}
          </div>
        </div>
        <img
          src={ABOUT.image}
          alt={T("Les étudiants de l'IUP-Santé")}
          className="w-full object-cover"
        />
      </div>
      <p className={`mt-8 ${p}`}>{ABOUT.experience}</p>
    </section>
  );
}

export async function GovernanceSection({ withIntro }: { withIntro?: boolean }) {
  const T = await getT();
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      {withIntro && (
        <div className="mb-12 space-y-3">
          {GOVERNANCE.intro.map((t) => (
            <p key={t} className={p}>
              {T(t)}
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
            <h2 className="font-[family-name:var(--font-roboto)] text-[26px] text-[#670CD7]">
              {T(col.title)}
            </h2>
            <p className={`mt-5 ${p}`}>{T(col.intro)}</p>
            <div className="mt-5 space-y-4">
              {col.items.map((t) => (
                <p key={t} className={`${p} [&_strong]:font-semibold [&_strong]:text-[#670CD7]`}>
                  <Html html={T(t)} />
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
      <h2 className="mt-14 font-[family-name:var(--font-roboto)] text-[26px] text-[#670CD7]">
        {T('+ L’équipe de Direction :')}
      </h2>
      <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
        {GOVERNANCE.team.map((m) => (
          <div key={m.name} className="text-center">
            <div className="relative mx-auto size-[186px]">
              {m.photo ? (
                <img
                  src={m.photo}
                  alt={T(m.name)}
                  className="size-full rounded-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center rounded-full bg-[#C4C4C4]">
                  <UserRound className="size-28 fill-[#E6E6E6] stroke-0" />
                </div>
              )}
            </div>
            <p className="mt-5 border-b border-[#0ABA00] pb-2 text-[14px] font-medium text-[#670CD7]">
              {T(m.name)}
            </p>
            <p className="mt-3 text-[14px] text-[#670CD7]">{T(m.role)}</p>
            <p className="mt-2 text-[12px] text-[#670CD7] italic">{T(m.bio)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export async function DirectorWordSection({ withPhoto }: { withPhoto?: boolean }) {
  const T = await getT();
  const d = DIRECTOR_WORD;
  return (
    <section className="mx-auto max-w-[1140px] px-4 py-12">
      <p className="text-center text-[22px] text-[#0ABA00] italic">{T(d.quote)}</p>
      <div className={`mt-8 grid gap-10 ${withPhoto ? 'md:grid-cols-[1fr_2fr]' : ''}`}>
        {withPhoto && (
          <img
            src={d.photo}
            alt={T('M. Ibrahima COULIBALY')}
            className="w-full rounded-full object-cover"
          />
        )}
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <Title>{T('Mot du Directeur')}</Title>
            <p className="mt-4 font-semibold text-[#0ABA00]">{T(d.greeting)}</p>
            <div className="mt-4 space-y-3">
              {d.left.map((t) => (
                <p key={t} className={`${p} [&_strong]:text-[#333]`}>
                  <Html html={T(t)} />
                </p>
              ))}
            </div>
          </div>
          <div>
            <p className={p}>{T(d.commitment)}</p>
            <ul className="mt-3 list-disc space-y-2 pl-6">
              {d.commitments.map((t) => (
                <li key={t} className={`${p} [&_strong]:text-[#670CD7]`}>
                  <Html html={T(t)} />
                </li>
              ))}
            </ul>
            <p className="mt-4 font-[Segoe_Print,'Comic_Sans_MS',cursive] text-[14px] leading-[1.6] tracking-wide text-[#23014E] uppercase">
              {T(d.handwritten)}
            </p>
            <div className="mt-4 space-y-3">
              {d.right.map((t) => (
                <p key={t} className={`${p} [&_strong]:text-[#333]`}>
                  <Html html={T(t)} />
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-8 text-center font-[Segoe_Print,'Comic_Sans_MS',cursive] text-[18px] text-[#0ABA00] uppercase">
        {T(d.closing)}
      </p>
      <img
        src={d.signature}
        alt={T("Signature d'Ibrahima Coulibaly")}
        className="mx-auto mt-4 h-[100px] w-auto"
      />
      <p className="text-center text-[12px] tracking-wide text-[#333] uppercase">
        {T(d.signatureCaption)}
      </p>
    </section>
  );
}

export async function MissionVisionSection() {
  const T = await getT();
  const m = MISSION;
  return (
    <>
      <section className="mx-auto grid max-w-[1140px] items-center gap-10 px-4 py-12 md:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="border-b border-[#0ABA00] pb-2 font-[family-name:var(--font-roboto)] text-[28px] font-bold tracking-[3px] text-[#0ABA00]">
            {T('Mission')}
          </h2>
          <p className="mt-4 text-[15px] text-[#333]">{T(m.mission.lead)}</p>
          <p className="mt-4 text-[16px] leading-[1.6] text-[#670CD7]">{T(m.mission.quote)}</p>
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
            <h2 className="border-b border-[#0ABA00] pb-2 font-[family-name:var(--font-roboto)] text-[28px] font-bold tracking-[3px] text-[#0ABA00]">
              {T('Vision')}
            </h2>
            <p className="mt-4 text-[15px] text-[#333]">{T(m.vision.lead)}</p>
            <p className="mt-4 text-[16px] leading-[1.6] text-[#670CD7]">{T(m.vision.quote)}</p>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-[1140px] gap-10 px-4 py-12 md:grid-cols-2">
        <div>
          <h2 className="border-b border-[#670CD7] pb-2 font-[family-name:var(--font-roboto)] text-[28px] font-bold tracking-[3px] text-[#0ABA00]">
            {T('Valeurs')}
          </h2>
          <p className="mt-6 font-[family-name:var(--font-roboto)] text-[30px] leading-[1.25] font-bold text-[#670CD7]">
            {T(m.values.title)}
          </p>
          <p className="mt-8 text-[15px] text-[#333]">{T(m.values.lead)}</p>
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

async function Value({ v }: { v: { name: string; text: string[] } }) {
  const T = await getT();
  return (
    <div className="mt-6">
      <h3 className="text-[18px] font-bold text-[#0ABA00]">{T(v.name)}</h3>
      <div className="mt-2 space-y-1">
        {v.text.map((t) => (
          <p key={t} className={p}>
            {T(t)}
          </p>
        ))}
      </div>
    </div>
  );
}

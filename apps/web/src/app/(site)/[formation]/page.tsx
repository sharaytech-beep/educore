import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FormationPage } from '@/site/components/formations';
import { FORMATIONS } from '@/site/content/formations';

type Props = { params: Promise<{ formation: string }> };

/** Fiches formation, aux mêmes adresses que sur iupsante.sn ; toute autre adresse donne une page introuvable. */
export const dynamicParams = false;
export function generateStaticParams() {
  return FORMATIONS.map((f) => ({ formation: f.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { formation } = await params;
  const f = FORMATIONS.find((x) => x.slug === formation);
  return {
    title: {
      absolute: f ? `${f.name}${f.option ? ` – ${f.option}` : ''} – IUP-Santé` : 'IUP-Santé',
    },
  };
}

export default async function Page({ params }: Props) {
  const { formation } = await params;
  const f = FORMATIONS.find((x) => x.slug === formation);
  if (!f) notFound();
  return <FormationPage f={f} />;
}

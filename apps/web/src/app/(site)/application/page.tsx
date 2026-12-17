import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { toString as qrToString } from 'qrcode';
import { PageBanner } from '@/site/components/chrome';
import { InstallApp } from '@/site/components/install-app';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Télécharger l’application – IUP-Santé' },
  description:
    'Installez l’application EDUCORE de l’IUP-Santé sur Android ou iPhone : emploi du temps, notes, paiements, documents et cours.',
};

/** « Télécharger l'application » : installation de l'application EDUCORE sur Android, iPhone ou depuis un ordinateur. */
export default async function Page() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  const url = `${proto}://${host}/application`;
  const qrSvg = await qrToString(url, {
    type: 'svg',
    margin: 1,
    color: { dark: '#1E0B3D', light: '#FFFFFF' },
  });
  return (
    <>
      <PageBanner
        title="Télécharger l’application"
        crumbs={[{ label: 'Application' }]}
        image={DEFAULT_BANNER}
      />
      <section className="mx-auto max-w-[1140px] px-4 py-12 font-sans">
        <InstallApp qrSvg={qrSvg} url={url} />
      </section>
    </>
  );
}

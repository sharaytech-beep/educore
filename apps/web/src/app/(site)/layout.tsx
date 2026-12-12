import { Poppins, Roboto } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteShell } from '@/site/components/chrome';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});
const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
  display: 'swap',
});

/** Site public d'IUP-Santé (D-87) : les visiteurs y arrivent ; « EDUCORE » mène à l'application. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${poppins.variable} ${roboto.variable}`}>
      <SiteShell>{children}</SiteShell>
    </div>
  );
}

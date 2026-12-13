import { DM_Sans, Manrope, Playfair_Display } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteShell } from '@/site/components/chrome';

/** Titres et éléments d'interface (prototype validé : Manrope). La variable garde son nom historique. */
const poppins = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
});
/** Titres d'apparat des pages (L’Institut, Qui sommes-nous ?…). */
const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-display',
  display: 'swap',
});
/** Texte courant (prototype validé : DM Sans). La variable garde son nom historique. */
const roboto = DM_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700', '800'],
  variable: '--font-roboto',
  display: 'swap',
});

/** Site public d'IUP-Santé (D-87) : les visiteurs y arrivent ; « EDUCORE » mène à l'application. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${poppins.variable} ${roboto.variable} ${playfair.variable}`}>
      <SiteShell>{children}</SiteShell>
    </div>
  );
}

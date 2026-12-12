import { Fraunces, Inter } from 'next/font/google';
import type { CSSProperties, ReactNode } from 'react';
import { SiteShell } from '@/site/components/chrome';

/** Titres : Fraunces (à empattements, éditoriale) ; texte : Inter. */
const serif = Fraunces({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});
const sans = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
  display: 'swap',
});

/**
 * Site public d'IUP-Santé (D-87) : les visiteurs y arrivent ; « Espace EDUCORE » mène à l'application. Les anciennes
 * variables de police des pages intérieures pointent vers Inter.
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${serif.variable} ${sans.variable}`}
      style={
        {
          '--font-poppins': 'var(--font-sans)',
          '--font-roboto': 'var(--font-sans)',
        } as CSSProperties
      }
    >
      <SiteShell>{children}</SiteShell>
    </div>
  );
}

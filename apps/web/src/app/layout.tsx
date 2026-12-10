import type { Metadata } from 'next';
import { Carlito } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// Police de la charte : Calibri (Microsoft, non distribuable sur le web). Utilisée si elle est installée sur le poste,
// sinon Carlito, police libre aux mêmes dimensions (DECISIONS D-17).
const carlito = Carlito({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-carlito',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'EDUCORE', template: '%s · EDUCORE' },
  description: "Plateforme intégrée de gestion d'établissements universitaires et professionnels",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={carlito.variable}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}

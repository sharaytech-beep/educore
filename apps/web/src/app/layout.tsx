import type { Metadata, Viewport } from 'next';
import { Carlito } from 'next/font/google';
import type { ReactNode } from 'react';
import { PwaRegister } from '@/components/pwa-register';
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
  applicationName: 'EDUCORE',
  appleWebApp: { capable: true, title: 'EDUCORE', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }],
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#1E0B3D',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning : les écrans d'accueil de l'application posent data-welcome avant le chargement.
    <html lang="fr" className={carlito.variable} suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}

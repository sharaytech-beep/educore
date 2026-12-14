import type { CSSProperties, ReactNode } from 'react';
import { SiteShell } from '@/site/components/chrome';

/**
 * Police du site : Calibri, comme EDUCORE (Carlito, son équivalent libre, quand Calibri n'est pas installée).
 * Les anciennes variables (Poppins pour les titres, Roboto pour le texte) pointent désormais sur Calibri.
 */
const CALIBRI = "Calibri, var(--font-carlito), 'Segoe UI', Arial, sans-serif";
const fonts = { '--font-poppins': CALIBRI, '--font-roboto': CALIBRI } as CSSProperties;

/** Site public d'IUP-Santé (D-87) : les visiteurs y arrivent ; « EDUCORE » mène à l'application. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div style={fonts}>
      <SiteShell>{children}</SiteShell>
    </div>
  );
}

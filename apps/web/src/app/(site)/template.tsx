import type { ReactNode } from 'react';

/** Recréé à chaque changement de page : la nouvelle page entre en fondu (globals.css, .site-page-in). */
export default function SiteTemplate({ children }: { children: ReactNode }) {
  return <div className="site-page-in">{children}</div>;
}

import type { Metadata } from 'next';
import { LibraryBrowser } from '@/components/library/library-browser';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Bibliothèque numérique' };

export default function Page() {
  return (
    <>
      <PortalTitle
        title="Bibliothèque numérique"
        description="Ouvrages et ressources de vos formations."
      />
      <LibraryBrowser />
    </>
  );
}

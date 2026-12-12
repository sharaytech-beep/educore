import type { Metadata } from 'next';
import { LibraryBrowser } from '@/components/library/library-browser';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Bibliothèque numérique' };

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Bibliothèque numérique"
        description="Livres, cours, vidéos et liens, ouverts à tout l’établissement ou à certaines formations."
      />
      <LibraryBrowser />
    </div>
  );
}

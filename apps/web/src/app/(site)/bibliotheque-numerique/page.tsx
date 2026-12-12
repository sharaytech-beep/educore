import type { Metadata } from 'next';
import { LibraryBrowser } from '@/components/library/library-browser';
import { ToastProvider } from '@/components/ui/toast';
import { PageBanner } from '@/site/components/chrome';
import { DEFAULT_BANNER } from '@/site/content/site';

export const metadata: Metadata = { title: { absolute: 'Bibliothèque numérique – IUP-Santé' } };

/**
 * Bibliothèque numérique du site : celle d'EDUCORE (module 22), réservée aux étudiants et au personnel connectés.
 * Sans session, invitation à se connecter puis retour ici.
 */
export default function Page() {
  return (
    <>
      <PageBanner
        title="Bibliothèque numérique"
        crumbs={[{ label: 'Bibliothèque numérique' }]}
        image={DEFAULT_BANNER}
      />
      <section className="mx-auto max-w-[1140px] px-4 py-10 font-sans text-base text-ink">
        <ToastProvider>
          <LibraryBrowser loginPath="/bibliotheque-numerique" />
        </ToastProvider>
      </section>
    </>
  );
}

import type { Metadata } from 'next';
import { SiteHero } from '@/site/components/site-hero';
import { SiteLibrary } from '@/site/components/site-library';
import { photo } from '@/site/content/site';

export const metadata: Metadata = {
  title: { absolute: 'Bibliothèque numérique – IUP-Santé' },
  description: 'Ouvrages et ressources en santé de l’IUP-Santé, à lire avec son compte EDUCORE.',
};

/**
 * Bibliothèque numérique du site : celle d'EDUCORE (module 22), réservée aux étudiants et au personnel connectés.
 * Sans session, vitrine du catalogue (titres, couvertures) ; « Lire » mène à la connexion puis revient ici.
 */
export default function Page() {
  return (
    <>
      <SiteHero
        title="Bibliothèque numérique"
        crumb="Bibliothèque numérique"
        subtitle="Ouvrages et ressources en santé, à lire avec votre compte EDUCORE."
        image={photo('recherche-anatomie')}
        alt="Étudiants de l’IUP-Santé étudiant une planche d’anatomie"
      />
      <SiteLibrary />
    </>
  );
}

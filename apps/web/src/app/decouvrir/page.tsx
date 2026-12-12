import type { Metadata } from 'next';
import { Landing, type Contact } from '@/components/marketing/landing';

export const metadata: Metadata = {
  title: 'EDUCORE — gestion des établissements d’enseignement supérieur',
  description:
    'Admissions, inscriptions, notes et bulletins, finances en FCFA, présences, portails étudiant, parent et enseignant.',
};

// Les coordonnées de contact sont lues au démarrage du serveur (variables d'environnement), pas figées au build.
export const dynamic = 'force-dynamic';

function contact(): Contact {
  const email = process.env.CONTACT_EMAIL?.trim();
  const whatsapp = process.env.CONTACT_WHATSAPP?.replace(/\D/g, '');
  return {
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
    whatsapp: whatsapp && whatsapp.length >= 8 ? whatsapp : undefined,
  };
}

/** Page de présentation publique : l'adresse principale y mène les visiteurs sans session. */
export default function Page() {
  return <Landing contact={contact()} />;
}

import type { Metadata } from 'next';
import { InstitutPage } from '@/site/components/institut-page';

export const metadata: Metadata = {
  title: { absolute: 'Institut – IUP-Santé' },
  description:
    'L’IUP-Santé, établissement privé d’enseignement supérieur en santé : présentation, gouvernance, équipe de direction, mot du Directeur, mission, vision et valeurs.',
};

export default function Page() {
  return <InstitutPage />;
}

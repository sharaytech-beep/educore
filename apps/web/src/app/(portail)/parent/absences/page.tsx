import type { Metadata } from 'next';
import { GuardianSectionPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Absences' };

export default function Page() {
  return <GuardianSectionPage section="absences" />;
}

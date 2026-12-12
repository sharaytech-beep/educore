import type { Metadata } from 'next';
import { StudentAgendaPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Emploi du temps' };

export default function Page() {
  return <StudentAgendaPage />;
}

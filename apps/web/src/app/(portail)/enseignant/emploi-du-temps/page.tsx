import type { Metadata } from 'next';
import { TeacherAgendaPage } from '@/components/portal/pages';

export const metadata: Metadata = { title: 'Emploi du temps' };

export default function Page() {
  return <TeacherAgendaPage />;
}

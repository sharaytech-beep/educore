import type { Metadata } from 'next';
import { AcademicYears } from '@/components/institution/academic-years';

export const metadata: Metadata = { title: 'Années académiques' };

export default function AcademicYearsPage() {
  return <AcademicYears />;
}

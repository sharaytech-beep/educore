import type { Metadata } from 'next';
import { CampusesAndDepartments } from '@/components/institution/campuses';

export const metadata: Metadata = { title: 'Campus et départements' };

export default function CampusPage() {
  return <CampusesAndDepartments />;
}

import type { Metadata } from 'next';
import { RoomsAndBuildings } from '@/components/institution/rooms';

export const metadata: Metadata = { title: 'Bâtiments et salles' };

export default function RoomsPage() {
  return <RoomsAndBuildings />;
}

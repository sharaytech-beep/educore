import type { Metadata } from 'next';
import { Rooms } from '@/components/institution/rooms';

export const metadata: Metadata = { title: 'Salles' };

export default function RoomsPage() {
  return <Rooms />;
}

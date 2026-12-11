import type { Metadata } from 'next';
import { UserDetail } from '@/components/users/user-detail';

export const metadata: Metadata = { title: 'Utilisateur' };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UserDetail id={id} />;
}

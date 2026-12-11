import type { Metadata } from 'next';
import { RoleEditor } from '@/components/users/role-editor';

export const metadata: Metadata = { title: 'Rôle' };

export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RoleEditor id={id} />;
}

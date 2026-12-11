import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/page-header';
import { UsersList } from '@/components/users/users-list';

export const metadata: Metadata = { title: 'Utilisateurs' };

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Utilisateurs"
        description="Comptes, rôles et accès du personnel de l’établissement."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Utilisateurs' }]}
      />
      <UsersList />
    </div>
  );
}

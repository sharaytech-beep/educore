import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/page-header';
import { RolesList } from '@/components/users/roles-list';

export const metadata: Metadata = { title: 'Rôles et permissions' };

export default function RolesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Rôles et permissions"
        breadcrumbs={[{ label: 'Administration' }, { label: 'Rôles et permissions' }]}
      />
      <RolesList />
    </div>
  );
}

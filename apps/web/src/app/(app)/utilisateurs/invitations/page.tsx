import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/page-header';
import { InvitationsList } from '@/components/users/invitations-list';

export const metadata: Metadata = { title: 'Invitations en attente' };

export default function InvitationsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Invitations en attente"
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Utilisateurs', href: '/utilisateurs' },
          { label: 'Invitations' },
        ]}
      />
      <InvitationsList />
    </div>
  );
}

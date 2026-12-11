import type { Metadata } from 'next';
import { AuditLog } from '@/components/audit/audit-log';
import { PageHeader } from '@/components/ui/page-header';

export const metadata: Metadata = { title: 'Journal d’audit' };

/** Journal d'audit de l'établissement actif : permission audit.log.read vérifiée par l'API. */
export default function AuditLogPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Journal d’audit"
        description="Opérations sensibles de l’établissement : qui, quoi, quand, avant et après. Les entrées ne peuvent être ni modifiées ni supprimées."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Journal d’audit' }]}
      />
      <AuditLog />
    </div>
  );
}

import type { ReactNode } from 'react';
import { ReportTabs } from '@/components/reporting/reports';
import { PageHeader } from '@/components/ui/page-header';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Rapports"
        description="Indicateurs administratifs, pédagogiques et financiers, calculés en base, filtrables et exportables."
        breadcrumbs={[{ label: 'Tableau de bord', href: '/' }, { label: 'Rapports' }]}
      />
      <ReportTabs />
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';
import { InstitutionTabs } from '@/components/institution/tabs';

export default function InstitutionLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold text-navy">Établissement</h1>
      <InstitutionTabs />
      {children}
    </div>
  );
}

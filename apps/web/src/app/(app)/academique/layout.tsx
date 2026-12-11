import type { ReactNode } from 'react';
import { AcademicsTabs } from '@/components/academics/academics-tabs';

export default function AcademicsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <AcademicsTabs />
      {children}
    </div>
  );
}

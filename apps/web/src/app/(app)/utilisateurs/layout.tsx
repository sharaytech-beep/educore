import type { ReactNode } from 'react';
import { UsersTabs } from '@/components/users/users-tabs';

export default function UsersLayout({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-6">
      <UsersTabs />
      {children}
    </div>
  );
}

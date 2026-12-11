'use client';

import { MailPlus, ShieldCheck, Users } from 'lucide-react';
import { useMe } from '@/components/providers/me-provider';
import { SectionTabs } from '@/components/ui/section-tabs';

export function UsersTabs() {
  const me = useMe();
  const has = (p: string) => me.permissions.includes(p);
  const tabs = [
    ...(has('users.user.read')
      ? [{ href: '/utilisateurs', label: 'Utilisateurs', icon: Users }]
      : []),
    ...(has('users.user.invite')
      ? [{ href: '/utilisateurs/invitations', label: 'Invitations en attente', icon: MailPlus }]
      : []),
    ...(has('roles.role.read')
      ? [{ href: '/utilisateurs/roles', label: 'Rôles et permissions', icon: ShieldCheck }]
      : []),
  ];
  return <SectionTabs tabs={tabs} label="Sections des utilisateurs" />;
}

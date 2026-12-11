import type { Metadata } from 'next';
import { AccountSecurity } from '@/components/auth/account-security';
import { EditProfileButton } from '@/components/auth/edit-profile';
import { MySessions } from '@/components/auth/my-sessions';
import { NotificationPreferences } from '@/components/communication/settings';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/states';
import { requireMe } from '@/lib/session';

export const metadata: Metadata = { title: 'Mon compte' };

export default async function AccountPage() {
  const me = await requireMe('/mon-compte');
  const rows: Array<[string, string]> = [
    ['Nom', `${me.user.firstName} ${me.user.lastName}`],
    ['Adresse e-mail', me.user.email],
    ['Établissement actif', me.activeInstitution?.name ?? '—'],
    ['Établissements accessibles', me.institutions.map((i) => i.name).join(', ') || '—'],
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon compte"
        description="Vos informations et la sécurité de votre accès."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profil" actions={<EditProfileButton />}>
          <dl className="divide-y divide-line text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-medium text-navy">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <AccountSecurity />
      </div>
      <NotificationPreferences />
      <MySessions />
    </div>
  );
}

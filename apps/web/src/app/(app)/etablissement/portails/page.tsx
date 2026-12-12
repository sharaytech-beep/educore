import type { Metadata } from 'next';
import { PortalSettingsForm } from '@/components/portal/profile';

export const metadata: Metadata = { title: 'Portails' };

export default function PortalsSettingsPage() {
  return <PortalSettingsForm />;
}

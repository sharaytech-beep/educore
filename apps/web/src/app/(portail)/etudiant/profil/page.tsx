import type { Metadata } from 'next';
import { SelfProfile } from '@/components/portal/profile';
import { PortalTitle } from '@/components/portal/shell';

export const metadata: Metadata = { title: 'Mon profil' };

export default function Page() {
  return (
    <>
      <PortalTitle title="Mon profil" />
      <SelfProfile />
    </>
  );
}

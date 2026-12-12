import type { Metadata } from 'next';
import { FormationsPage } from '@/site/components/formations';

export const metadata: Metadata = { title: { absolute: 'Formations – IUP-Santé' } };

export default function Page() {
  return (
    <>
      <FormationsPage />
    </>
  );
}

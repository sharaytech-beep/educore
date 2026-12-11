import type { Metadata } from 'next';
import { PaymentView } from '@/components/finance/payments';

export const metadata: Metadata = { title: 'Paiement' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaymentView id={id} />;
}

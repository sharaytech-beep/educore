import type { Metadata } from 'next';
import { PaymentReturn } from '@/components/finance/payment-return';

export const metadata: Metadata = { title: 'Paiement en ligne' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ paiement?: string }>;
}) {
  const { paiement } = await searchParams;
  return <PaymentReturn id={paiement ?? null} />;
}

import type { Metadata } from 'next';
import { InvoiceView } from '@/components/finance/invoice-detail';

export const metadata: Metadata = { title: 'Facture' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoiceView id={id} />;
}

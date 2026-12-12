'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { REPORT_SECTIONS, useAllowedCategories } from '@/components/reporting/reports';
import { EmptyState } from '@/components/ui/states';

/** Ouvre le premier rapport autorisé. */
export default function Page() {
  const allowed = useAllowedCategories();
  const router = useRouter();
  const slug = Object.entries(REPORT_SECTIONS).find(([, c]) => allowed.includes(c))?.[0];
  useEffect(() => {
    if (slug) router.replace(`/rapports/${slug}`);
  }, [slug, router]);
  if (slug) return null;
  return (
    <EmptyState title="Aucun rapport accessible">
      Votre rôle ne donne accès à aucun rapport. Demandez à l’administrateur de l’établissement.
    </EmptyState>
  );
}

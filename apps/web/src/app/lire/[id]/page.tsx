'use client';

import type { LibraryResourceDto } from '@educore/validation';
import { useParams } from 'next/navigation';
import { Flipbook } from '@/components/library/flipbook';
import { LoadError, Loading } from '@/components/ui/states';
import { useApi } from '@/lib/use-api';

/**
 * Lecture d'un livre de la bibliothèque numérique en flipbook (pages qui se tournent). Page protégée : sans session,
 * la première barrière renvoie vers la connexion ; l'API vérifie ensuite que le lecteur a accès à ce livre.
 */
export default function Page() {
  const { id } = useParams<{ id: string }>();
  const resource = useApi<LibraryResourceDto>(`/library/resources/${id}`);
  if (resource.loading && !resource.data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#1E0B3D]">
        <Loading />
      </div>
    );
  }
  if (resource.error || !resource.data) {
    return (
      <div className="mx-auto max-w-md p-8">
        <LoadError
          message={resource.error?.message ?? 'Livre introuvable.'}
          onRetry={resource.reload}
        />
      </div>
    );
  }
  return <Flipbook src={`/api/v1/library/resources/${id}/file`} title={resource.data.title} />;
}

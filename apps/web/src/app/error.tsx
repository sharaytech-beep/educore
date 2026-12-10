'use client';

import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 rounded-lg bg-white p-8 text-center shadow-sm ring-1 ring-black/5">
        <h1 className="text-xl font-semibold text-navy">
          Le service est momentanément indisponible
        </h1>
        <p className="text-sm text-muted">
          Réessayez dans quelques instants. Si le problème continue, contactez l’administrateur.
        </p>
        <Button onClick={reset}>Réessayer</Button>
      </div>
    </main>
  );
}

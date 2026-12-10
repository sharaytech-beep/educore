import type { ReactNode } from 'react';

/** Cadre des pages d'authentification. */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-sm ring-1 ring-black/5">
        <p className="text-sm font-semibold tracking-widest text-primary">EDUCORE</p>
        <h1 className="mt-2 text-2xl font-semibold text-navy">{title}</h1>
        {description && <div className="mt-2 text-sm text-muted">{description}</div>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

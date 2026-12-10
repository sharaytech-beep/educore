'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';

export function LogoutButton({ variant = 'button' }: { variant?: 'button' | 'link' }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    await apiFetch('/auth/logout', { method: 'POST' });
    router.replace('/connexion');
    router.refresh();
  }

  if (variant === 'link') {
    return (
      <button
        type="button"
        onClick={logout}
        className="text-muted hover:underline"
        disabled={loading}
      >
        Se déconnecter
      </button>
    );
  }
  return (
    <Button variant="secondary" onClick={logout} loading={loading}>
      Se déconnecter
    </Button>
  );
}

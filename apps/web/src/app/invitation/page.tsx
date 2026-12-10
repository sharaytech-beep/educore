import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { AcceptInvitationForm, type InvitationPreview } from '@/components/auth/invitation-form';
import { Alert } from '@/components/ui/alert';

export const metadata: Metadata = { title: 'Invitation' };

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

async function loadPreview(token: string): Promise<InvitationPreview | null> {
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return null;
  const res = await fetch(`${API_INTERNAL_URL}/api/v1/invitations/${token}`, { cache: 'no-store' });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Invitation illisible : ${res.status}`);
  return (await res.json()) as InvitationPreview;
}

export default async function InvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const preview = token ? await loadPreview(token) : null;
  if (!token || !preview) {
    return (
      <AuthCard title="Invitation">
        <Alert tone="error">
          Cette invitation est invalide ou a expiré. Demandez à votre établissement de vous en
          envoyer une nouvelle.
        </Alert>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={`Rejoindre ${preview.institutionName}`}>
      <AcceptInvitationForm token={token} preview={preview} />
    </AuthCard>
  );
}

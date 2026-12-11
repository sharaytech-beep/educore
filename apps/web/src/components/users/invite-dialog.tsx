'use client';

import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { EMPTY_ROLE_CHOICE, roleBody, RoleFields, type RoleChoice } from './role-form';

/** Invitation par e-mail avec un rôle et une portée (lien valable 7 jours). */
export function InviteDialog({
  open,
  onClose,
  onInvited,
}: {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
}) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [choice, setChoice] = useState<RoleChoice>(EMPTY_ROLE_CHOICE);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    setEmail('');
    setChoice(EMPTY_ROLE_CHOICE);
    setError(null);
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch('/invitations', { body: { email, ...roleBody(choice) } });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(`Invitation envoyée à ${email.trim().toLowerCase()}.`);
    onInvited();
    close();
  }

  return (
    <Dialog open={open} onClose={close} title="Inviter un utilisateur">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          La personne reçoit un lien valable 7 jours pour créer son compte (ou rejoindre
          l’établissement si elle en a déjà un).
        </p>
        <Field
          label="Adresse e-mail *"
          type="email"
          value={email}
          autoComplete="off"
          error={fieldError(error, 'email')}
          onChange={(e) => setEmail(e.target.value)}
        />
        <RoleFields value={choice} onChange={setChoice} error={error} />
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Envoyer l’invitation
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

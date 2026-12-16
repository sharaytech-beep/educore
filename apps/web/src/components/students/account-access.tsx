'use client';

import type { StudentDetail } from '@educore/validation';
import { KeyRound, Mail, Send, UserX } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { frDate } from './shared';

/**
 * Espace étudiant (module 17) depuis la fiche : ouvrir l'accès (invitation par e-mail, ou compte existant relié
 * tout de suite), renvoyer l'invitation, fermer l'accès. Les règles sont appliquées par l'API.
 */
export function StudentAccountButton({
  student,
  onChange,
}: {
  student: StudentDetail;
  onChange: (student: StudentDetail) => void;
}) {
  const [open, setOpen] = useState(false);
  const account = student.account;
  if (!account) return null;
  const label = account.email
    ? 'Espace étudiant ouvert'
    : account.invitation
      ? 'Invitation envoyée'
      : 'Ouvrir l’espace étudiant';
  return (
    <>
      <Button
        variant={account.email ? 'ghost' : 'secondary'}
        icon={<KeyRound className="size-4" />}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <AccountDialog
        open={open}
        student={student}
        onClose={() => setOpen(false)}
        onChange={onChange}
      />
    </>
  );
}

function AccountDialog({
  open,
  student,
  onClose,
  onChange,
}: {
  open: boolean;
  student: StudentDetail;
  onClose: () => void;
  onChange: (student: StudentDetail) => void;
}) {
  const toast = useToast();
  const account = student.account!;
  const [email, setEmail] = useState(account.invitation?.email ?? student.email ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    const result = await apiFetch<{ status: 'linked' | 'invited'; student: StudentDetail }>(
      `/students/${student.id}/account`,
      { body: { email } },
    );
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onChange(result.data.student);
    toast.success(
      result.data.status === 'linked'
        ? 'Compte existant relié : l’espace étudiant est ouvert.'
        : `Invitation envoyée à ${email.trim().toLowerCase()}.`,
    );
  }

  async function close() {
    setBusy(true);
    setCloseError(null);
    const result = await apiFetch<StudentDetail>(`/students/${student.id}/account`, {
      method: 'DELETE',
    });
    setBusy(false);
    if (!result.ok) return setCloseError(result.error.message);
    setClosing(false);
    onChange(result.data);
    setEmail(result.data.email ?? '');
    toast.success('Accès à l’espace étudiant fermé.');
  }

  return (
    <>
      <Dialog open={open && !closing} onClose={onClose} title="Espace étudiant">
        <div className="space-y-4">
          {account.email ? (
            <>
              <Alert tone="success">
                L’étudiant se connecte avec <strong>{account.email}</strong> et le mot de passe
                qu’il a choisi. S’il l’a oublié, il utilise « Mot de passe oublié » sur la page de
                connexion.
              </Alert>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={onClose}>
                  Fermer
                </Button>
                <Button
                  variant="danger"
                  icon={<UserX className="size-4" />}
                  onClick={() => setClosing(true)}
                >
                  Retirer l’accès
                </Button>
              </div>
            </>
          ) : (
            <>
              {account.invitation ? (
                <Alert tone="info">
                  Invitation envoyée à <strong>{account.invitation.email}</strong>, valable jusqu’au{' '}
                  {frDate(account.invitation.expiresAt)}. L’étudiant clique sur le lien reçu pour
                  créer son compte et choisir son mot de passe ; il pourra ensuite se connecter.
                  Pensez à vérifier les courriers indésirables.
                </Alert>
              ) : (
                <p className="text-sm text-muted">
                  L’étudiant reçoit un e-mail avec un lien pour créer son compte et choisir son mot
                  de passe. Si l’adresse est déjà celle d’un compte de l’établissement, ce compte
                  est relié au dossier tout de suite.
                </p>
              )}
              <Field
                label="Adresse e-mail de connexion"
                type="email"
                required
                leading={<Mail className="size-4" />}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldError(error, 'email')}
              />
              {error && !error.details?.length && <Alert tone="error">{error.message}</Alert>}
              <div className="flex flex-wrap justify-end gap-2">
                {account.invitation && (
                  <Button variant="ghost" disabled={busy} onClick={() => setClosing(true)}>
                    Annuler l’invitation
                  </Button>
                )}
                <Button variant="secondary" onClick={onClose}>
                  Fermer
                </Button>
                <Button
                  loading={busy}
                  disabled={!email.trim()}
                  icon={<Send className="size-4" />}
                  onClick={() => void send()}
                >
                  {account.invitation ? 'Renvoyer l’invitation' : 'Envoyer l’invitation'}
                </Button>
              </div>
            </>
          )}
        </div>
      </Dialog>
      <ConfirmDialog
        open={open && closing}
        title={account.email ? 'Retirer l’accès à l’espace étudiant' : 'Annuler l’invitation'}
        message={
          account.email
            ? `Le compte ${account.email} ne sera plus relié à ce dossier et perdra le rôle Étudiant. Le compte et le dossier sont conservés.`
            : 'Le lien envoyé ne fonctionnera plus.'
        }
        confirmLabel={account.email ? 'Retirer l’accès' : 'Annuler l’invitation'}
        danger
        loading={busy}
        error={closeError}
        onConfirm={() => void close()}
        onClose={() => setClosing(false)}
      />
    </>
  );
}

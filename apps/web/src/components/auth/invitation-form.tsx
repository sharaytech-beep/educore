'use client';

import { passwordSchema } from '@educore/validation';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';

export interface InvitationPreview {
  institutionName: string;
  email: string;
  roleName: string;
  accountExists: boolean;
  /** Identité déjà connue (dossier étudiant, fiche enseignant ou du personnel) : pas à ressaisir. */
  holder?: { firstName: string; lastName: string } | null;
  holderKind?: 'student' | 'staff' | null;
}

export function AcceptInvitationForm({
  token,
  preview,
}: {
  token: string;
  preview: InvitationPreview;
}) {
  const student = preview.holderKind === 'student' || (preview.holder && !preview.holderKind);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!preview.accountExists) {
      const parsed = passwordSchema.safeParse(password);
      const problem = !parsed.success
        ? (parsed.error.issues[0]?.message ?? 'Mot de passe invalide.')
        : password !== confirmation
          ? 'Les deux mots de passe ne correspondent pas.'
          : null;
      setLocalError(problem);
      if (problem) return;
    }
    setLoading(true);
    setError(null);
    const body = preview.accountExists
      ? { token }
      : preview.holder
        ? { token, password }
        : { token, firstName, lastName, password };
    const result = await apiFetch('/invitations/accept', { body });
    setLoading(false);
    if (result.ok) setDone(true);
    else setError(result.error);
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Alert tone="success">
          {preview.holder && student
            ? 'Votre compte est créé : connectez-vous avec votre adresse e-mail et votre mot de passe pour ouvrir votre espace étudiant.'
            : `Bienvenue ! Vous avez rejoint ${preview.institutionName}.`}
        </Alert>
        <Link href="/connexion" className="block text-center text-sm text-primary hover:underline">
          Se connecter
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && !error.details && <Alert tone="error">{error.message}</Alert>}
      {preview.holder ? (
        <Alert tone="info">
          Bienvenue{' '}
          <strong>
            {preview.holder.firstName} {preview.holder.lastName}
          </strong>{' '}
          !{' '}
          {preview.accountExists
            ? student
              ? 'Acceptez pour ouvrir votre espace étudiant.'
              : `Rôle proposé : ${preview.roleName}.`
            : student
              ? 'Choisissez votre mot de passe pour ouvrir votre espace étudiant.'
              : `Choisissez votre mot de passe pour rejoindre ${preview.institutionName} (${preview.roleName}).`}{' '}
          Vous vous connecterez avec <strong>{preview.email}</strong>.
        </Alert>
      ) : (
        <Alert tone="info">
          Rôle proposé : <strong>{preview.roleName}</strong>, pour l’adresse{' '}
          <strong>{preview.email}</strong>.
        </Alert>
      )}
      {preview.accountExists ? (
        <p className="text-sm text-navy">
          Vous avez déjà un compte EDUCORE : acceptez pour rejoindre cet établissement.
        </p>
      ) : (
        <>
          {!preview.holder && (
            <>
              <Field
                label="Prénom"
                autoComplete="given-name"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                error={fieldError(error, 'firstName')}
              />
              <Field
                label="Nom"
                autoComplete="family-name"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                error={fieldError(error, 'lastName')}
              />
            </>
          )}
          <Field
            label="Mot de passe"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="Au moins 10 caractères, avec au moins une lettre et un chiffre."
            error={localError ?? fieldError(error, 'password')}
          />
          <Field
            label="Confirmation"
            type="password"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </>
      )}
      <Button type="submit" className="w-full" loading={loading}>
        {preview.holder && !preview.accountExists ? 'Créer mon compte' : 'Accepter l’invitation'}
      </Button>
    </form>
  );
}

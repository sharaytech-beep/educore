'use client';

import { ROLE_SCOPE_LABELS, type PendingInvitationDto } from '@educore/validation';
import { MailPlus, RotateCw, UserPlus, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { DateDisplay, StatusBadge } from '@/components/ui/display';
import { Card } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { InviteDialog } from './invite-dialog';

/** Invitations envoyées et pas encore acceptées : renvoi (nouveau lien) ou révocation. */
export function InvitationsList() {
  const toast = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const [inviting, setInviting] = useState(false);
  const [revoking, setRevoking] = useState<PendingInvitationDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const reload = () => setReloadKey((k) => k + 1);

  async function resend(inv: PendingInvitationDto) {
    setBusy(inv.id);
    const result = await apiFetch(`/invitations/${inv.id}/resend`, { method: 'POST' });
    setBusy(null);
    if (!result.ok) return toast.error(result.error.message);
    toast.success(`Nouveau lien envoyé à ${inv.email}.`);
    reload();
  }

  async function revoke() {
    if (!revoking) return;
    setBusy(revoking.id);
    const result = await apiFetch(`/invitations/${revoking.id}/revoke`, { method: 'POST' });
    setBusy(null);
    setRevoking(null);
    if (!result.ok) return toast.error(result.error.message);
    toast.success('Invitation révoquée : le lien ne fonctionne plus.');
    reload();
  }

  const columns: DataColumn<PendingInvitationDto>[] = [
    {
      key: 'email',
      header: 'E-mail',
      render: (i) => <span className="font-medium text-navy">{i.email}</span>,
    },
    {
      key: 'role',
      header: 'Rôle proposé',
      render: (i) => (
        <span>
          {i.roleName}
          <span className="block text-xs text-muted">
            {i.scopeType === 'institution'
              ? ROLE_SCOPE_LABELS.institution
              : `${ROLE_SCOPE_LABELS[i.scopeType]} : ${i.scopeLabel ?? '—'}`}
          </span>
        </span>
      ),
    },
    {
      key: 'sent',
      header: 'Envoyée le',
      render: (i) => <DateDisplay value={i.createdAt} withTime />,
    },
    {
      key: 'expires',
      header: 'Échéance',
      render: (i) =>
        i.expired ? (
          <StatusBadge tone="danger">Expirée</StatusBadge>
        ) : (
          <DateDisplay value={i.expiresAt} />
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (i) => (
        <span className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCw className="size-3.5" />}
            loading={busy === i.id}
            onClick={() => void resend(i)}
          >
            Renvoyer
          </Button>
          <Button
            size="sm"
            variant="subtle"
            icon={<XCircle className="size-3.5" />}
            disabled={busy !== null}
            onClick={() => setRevoking(i)}
          >
            Révoquer
          </Button>
        </span>
      ),
    },
  ];

  return (
    <Card
      title="Invitations en attente"
      description="Un lien est valable 7 jours. Le renvoyer en crée un nouveau : l’ancien ne fonctionne plus."
      actions={
        <Button icon={<UserPlus className="size-4" />} onClick={() => setInviting(true)}>
          Inviter
        </Button>
      }
    >
      <DataTable
        endpoint="/invitations"
        columns={columns}
        unit="invitation(s)"
        searchPlaceholder="Rechercher un e-mail…"
        reloadKey={reloadKey}
        empty={{
          icon: <MailPlus className="size-6" />,
          title: 'Aucune invitation en attente',
          description: 'Les invitations acceptées ou révoquées n’apparaissent plus ici.',
        }}
      />
      <InviteDialog open={inviting} onClose={() => setInviting(false)} onInvited={reload} />
      <ConfirmDialog
        open={revoking !== null}
        title="Révoquer l’invitation"
        message={`Le lien envoyé à ${revoking?.email ?? ''} ne fonctionnera plus.`}
        confirmLabel="Révoquer"
        danger
        loading={busy !== null}
        onConfirm={() => void revoke()}
        onClose={() => setRevoking(null)}
      />
    </Card>
  );
}

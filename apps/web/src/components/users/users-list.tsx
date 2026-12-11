'use client';

import {
  MEMBER_STATUS_LABELS,
  MEMBER_STATUSES,
  type MemberStatus,
  type UserListItem,
} from '@educore/validation';
import { ShieldCheck, UserPlus, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { DateDisplay, StatusBadge } from '@/components/ui/display';
import { FilterSelect } from '@/components/ui/filter-select';
import { Card } from '@/components/ui/states';
import { InviteDialog } from './invite-dialog';
import { useRoleOptions } from './use-scopes';

const STATUS_TONE: Record<MemberStatus, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  invited: 'warning',
  disabled: 'neutral',
};

export function initials(first: string, last: string) {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

/** Liste des membres de l'établissement : recherche, filtres (rôle, statut, campus), export Excel. */
export function UsersList() {
  const router = useRouter();
  const canInvite = useCan('users.user.invite');
  const { roles, campuses } = useRoleOptions();
  const [status, setStatus] = useState('');
  const [roleId, setRoleId] = useState('');
  const [campusId, setCampusId] = useState('');
  const [inviting, setInviting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const columns: DataColumn<UserListItem>[] = [
    {
      key: 'name',
      header: 'Utilisateur',
      sortKey: 'lastName',
      render: (u) => (
        <span className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary">
            {initials(u.firstName, u.lastName)}
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-navy">
              {u.firstName} {u.lastName}
            </span>
            <span className="block truncate text-xs text-muted">{u.email}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'roles',
      header: 'Rôles',
      render: (u) =>
        u.roles.length === 0 ? (
          <span className="text-muted">Aucun rôle</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {u.roles.map((r) => (
              <Badge key={r.id} tone="info">
                {r.roleName}
                {r.scopeLabel ? ` · ${r.scopeLabel}` : ''}
              </Badge>
            ))}
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Statut',
      render: (u) => (
        <StatusBadge tone={STATUS_TONE[u.status]}>{MEMBER_STATUS_LABELS[u.status]}</StatusBadge>
      ),
    },
    {
      key: 'mfa',
      header: 'Double auth.',
      render: (u) =>
        u.mfaEnabled ? (
          <span className="inline-flex items-center gap-1 text-success">
            <ShieldCheck className="size-4" aria-hidden /> Activée
          </span>
        ) : (
          <span className="text-muted">Non</span>
        ),
    },
    {
      key: 'lastLogin',
      header: 'Dernière connexion',
      sortKey: 'lastLoginAt',
      render: (u) =>
        u.lastLoginAt ? (
          <DateDisplay value={u.lastLoginAt} withTime />
        ) : (
          <span className="text-muted">Jamais</span>
        ),
    },
  ];

  return (
    <Card
      title="Utilisateurs de l’établissement"
      description="Personnel administratif et enseignant ayant accès au back-office. Un compte n’est jamais supprimé : il est désactivé."
      actions={
        canInvite && (
          <Button icon={<UserPlus className="size-4" />} onClick={() => setInviting(true)}>
            Inviter
          </Button>
        )
      }
    >
      <DataTable
        endpoint="/users"
        exportPath="/users/export"
        columns={columns}
        unit="utilisateur(s)"
        searchPlaceholder="Nom, prénom ou e-mail…"
        params={{
          status: status || undefined,
          roleId: roleId || undefined,
          campusId: campusId || undefined,
        }}
        reloadKey={reloadKey}
        onRowClick={(u) => router.push(`/utilisateurs/${u.id}`)}
        filters={
          <>
            <FilterSelect label="Filtrer par rôle" value={roleId} onChange={setRoleId}>
              <option value="">Tous les rôles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Filtrer par statut" value={status} onChange={setStatus}>
              <option value="">Tous les statuts</option>
              {MEMBER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {MEMBER_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            {campuses.length > 1 && (
              <FilterSelect label="Filtrer par campus" value={campusId} onChange={setCampusId}>
                <option value="">Tous les campus</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
            )}
          </>
        }
        empty={{
          icon: <Users className="size-6" />,
          title: 'Aucun utilisateur',
          description: 'Invitez les membres du personnel pour leur donner accès.',
        }}
      />
      <InviteDialog
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={() => setReloadKey((k) => k + 1)}
      />
    </Card>
  );
}

'use client';

import {
  MEMBER_STATUS_LABELS,
  ROLE_SCOPE_LABELS,
  type AuditLogDto,
  type PaginatedResult,
  type UserDetail as UserDetailDto,
  type UserRoleDto,
} from '@educore/validation';
import {
  Laptop,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useCan } from '@/components/providers/me-provider';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { DateDisplay, StatusBadge } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { apiFetch, fieldError, type ApiError } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';
import { EMPTY_ROLE_CHOICE, roleBody, RoleFields, type RoleChoice } from './role-form';
import { initials } from './users-list';

function device(userAgent: string | null): string {
  if (!userAgent) return 'Appareil inconnu';
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Chrome\//.test(userAgent)
      ? 'Chrome'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : 'Navigateur';
  const os = /Windows/.test(userAgent)
    ? 'Windows'
    : /Android/.test(userAgent)
      ? 'Android'
      : /iPhone|iPad/.test(userAgent)
        ? 'iOS'
        : /Mac OS/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : '';
  return os ? `${browser} sur ${os}` : browser;
}

/** Fiche d'un utilisateur : identité, rôles et portées, sessions actives, activité, activation. */
export function UserDetail({ id }: { id: string }) {
  const toast = useToast();
  const canUpdate = useCan('users.user.update');
  const canDeactivate = useCan('users.user.deactivate');
  const canAssign = useCan('roles.assignment.manage');
  const canRevoke = useCan('users.session.revoke');
  const { data, error, loading, reload } = useApi<UserDetailDto>(`/users/${id}`);
  const [activityPage, setActivityPage] = useState(1);
  const activity = useApi<PaginatedResult<AuditLogDto>>(
    `/users/${id}/activity?page=${activityPage}&pageSize=10`,
  );
  const [confirm, setConfirm] = useState<null | 'toggle' | 'revoke-all' | { role: UserRoleDto }>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <LoadError message={error.message} onRetry={reload} />;
  if (!data) return null;
  const user = data;

  async function run(path: string, method: 'POST' | 'DELETE', success: string) {
    setBusy(true);
    setActionError(null);
    const result = await apiFetch(path, { method });
    setBusy(false);
    if (!result.ok) {
      setActionError(result.error.message);
      return false;
    }
    setConfirm(null);
    toast.success(success);
    reload();
    activity.reload();
    return true;
  }

  const active = user.status !== 'disabled';

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${user.firstName} ${user.lastName}`}
        description={user.email}
        breadcrumbs={[
          { label: 'Administration' },
          { label: 'Utilisateurs', href: '/utilisateurs' },
          { label: `${user.firstName} ${user.lastName}` },
        ]}
        actions={
          <>
            {canUpdate && !user.sharedAccount && (
              <Button
                variant="secondary"
                icon={<Pencil className="size-4" />}
                onClick={() => setEditing(true)}
              >
                Modifier
              </Button>
            )}
            {canDeactivate && (
              <Button
                variant={active ? 'secondary' : 'primary'}
                icon={active ? <UserX className="size-4" /> : <UserCheck className="size-4" />}
                onClick={() => {
                  setActionError(null);
                  setConfirm('toggle');
                }}
              >
                {active ? 'Désactiver' : 'Réactiver'}
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4">
          <div className="flex items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary text-lg font-semibold text-white">
              {initials(user.firstName, user.lastName)}
            </span>
            <div>
              <StatusBadge
                tone={
                  user.status === 'active'
                    ? 'success'
                    : user.status === 'invited'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {MEMBER_STATUS_LABELS[user.status]}
              </StatusBadge>
              <p className="mt-1 text-xs text-muted">
                Membre depuis le <DateDisplay value={user.memberSince} />
              </p>
            </div>
          </div>
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Double authentification</dt>
              <dd
                className={
                  user.mfaEnabled
                    ? 'flex items-center gap-1 text-success'
                    : 'flex items-center gap-1 text-muted'
                }
              >
                {user.mfaEnabled ? (
                  <ShieldCheck className="size-4" />
                ) : (
                  <ShieldOff className="size-4" />
                )}
                {user.mfaEnabled ? 'Activée' : 'Non activée'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Adresse e-mail</dt>
              <dd className="text-navy">{user.emailVerified ? 'Vérifiée' : 'Non vérifiée'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Dernière connexion</dt>
              <dd className="text-navy">
                {user.lastLoginAt ? <DateDisplay value={user.lastLoginAt} withTime /> : 'Jamais'}
              </dd>
            </div>
          </dl>
          {user.sharedAccount && (
            <p className="rounded-lg bg-surface p-3 text-xs text-muted">
              Ce compte appartient aussi à un autre établissement : seule la personne peut modifier
              son nom.
            </p>
          )}
        </Card>

        <Card
          title="Rôles"
          description="Chaque rôle s’applique à une portée : tout l’établissement, un campus ou un département."
          className="lg:col-span-2"
          actions={
            canAssign &&
            active && (
              <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>
                Attribuer un rôle
              </Button>
            )
          }
        >
          {user.roles.length === 0 ? (
            <p className="text-sm text-muted">
              Aucun rôle : cette personne n’a accès à aucun écran.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {user.roles.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-navy">{r.roleName}</p>
                    <p className="text-xs text-muted">
                      {r.scopeType === 'institution'
                        ? ROLE_SCOPE_LABELS.institution
                        : `${ROLE_SCOPE_LABELS[r.scopeType]} : ${r.scopeLabel ?? '—'}`}
                    </p>
                  </div>
                  {canAssign && (
                    <Button
                      size="sm"
                      variant="subtle"
                      icon={<Trash2 className="size-3.5" />}
                      onClick={() => {
                        setActionError(null);
                        setConfirm({ role: r });
                      }}
                    >
                      Retirer
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Sessions actives"
          description="Connexions ouvertes dans cet établissement."
          actions={
            canRevoke &&
            user.sessions.some((s) => !s.current) && (
              <Button
                size="sm"
                variant="secondary"
                icon={<LogOut className="size-3.5" />}
                onClick={() => {
                  setActionError(null);
                  setConfirm('revoke-all');
                }}
              >
                Tout fermer
              </Button>
            )
          }
        >
          {user.sessions.length === 0 ? (
            <p className="text-sm text-muted">Aucune session ouverte.</p>
          ) : (
            <ul className="divide-y divide-line">
              {user.sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-3 text-sm">
                  <Laptop className="size-5 shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-navy">
                      {device(s.userAgent)}
                      {s.current && <Badge tone="info"> Cette session</Badge>}
                    </p>
                    <p className="text-xs text-muted">
                      {s.ip ?? 'IP inconnue'} · active <DateDisplay value={s.lastSeenAt} withTime />
                    </p>
                  </div>
                  {canRevoke && !s.current && (
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() =>
                        void run(`/users/${user.id}/sessions/${s.id}`, 'DELETE', 'Session fermée.')
                      }
                    >
                      Fermer
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Activité récente"
          description="Opérations enregistrées dans le journal d’audit."
        >
          {activity.loading && !activity.data ? (
            <Loading />
          ) : !activity.data || activity.data.data.length === 0 ? (
            <EmptyState title="Aucune activité">
              Aucune opération enregistrée pour le moment.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <ul className="divide-y divide-line">
                {activity.data.data.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-navy">{a.label}</span>
                    <span className="shrink-0 text-xs text-muted">
                      <DateDisplay value={a.createdAt} withTime />
                    </span>
                  </li>
                ))}
              </ul>
              <Pagination meta={activity.data.meta} onPage={setActivityPage} unit="opération(s)" />
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm === 'toggle'
            ? active
              ? 'Désactiver le compte'
              : 'Réactiver le compte'
            : confirm === 'revoke-all'
              ? 'Fermer toutes les sessions'
              : 'Retirer le rôle'
        }
        message={
          confirm === 'toggle'
            ? active
              ? `${user.firstName} ${user.lastName} ne pourra plus accéder à l’établissement ; ses sessions sont fermées immédiatement. Ses données et son historique sont conservés.`
              : `${user.firstName} ${user.lastName} retrouvera ses accès avec ses rôles actuels.`
            : confirm === 'revoke-all'
              ? 'Toutes ses connexions dans cet établissement seront fermées.'
              : confirm && typeof confirm === 'object'
                ? `Le rôle « ${confirm.role.roleName} » sera retiré.`
                : ''
        }
        confirmLabel={
          confirm === 'toggle'
            ? active
              ? 'Désactiver'
              : 'Réactiver'
            : confirm === 'revoke-all'
              ? 'Fermer les sessions'
              : 'Retirer'
        }
        danger={confirm !== 'toggle' || active}
        loading={busy}
        error={actionError && <Alert tone="error">{actionError}</Alert>}
        onConfirm={() => {
          if (confirm === 'toggle') {
            void run(
              `/users/${user.id}/${active ? 'deactivate' : 'activate'}`,
              'POST',
              active ? 'Compte désactivé.' : 'Compte réactivé.',
            );
          } else if (confirm === 'revoke-all') {
            void run(`/users/${user.id}/sessions/revoke-all`, 'POST', 'Sessions fermées.');
          } else if (confirm) {
            void run(`/users/${user.id}/roles/${confirm.role.id}`, 'DELETE', 'Rôle retiré.');
          }
        }}
        onClose={() => setConfirm(null)}
      />
      <AssignRoleDialog
        userId={user.id}
        open={adding}
        onClose={() => setAdding(false)}
        onDone={() => {
          reload();
          activity.reload();
        }}
      />
      <EditUserDialog
        user={user}
        open={editing}
        onClose={() => setEditing(false)}
        onDone={() => {
          reload();
          activity.reload();
        }}
      />
    </div>
  );
}

function AssignRoleDialog({
  userId,
  open,
  onClose,
  onDone,
}: {
  userId: string;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [choice, setChoice] = useState<RoleChoice>(EMPTY_ROLE_CHOICE);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  function close() {
    setChoice(EMPTY_ROLE_CHOICE);
    setError(null);
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/users/${userId}/roles`, { body: roleBody(choice) });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    toast.success('Rôle attribué.');
    onDone();
    close();
  }

  return (
    <Dialog open={open} onClose={close} title="Attribuer un rôle">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {open && <RoleFields value={choice} onChange={setChoice} error={error} />}
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Attribuer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function EditUserDialog({
  user,
  open,
  onClose,
  onDone,
}: {
  user: UserDetailDto;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [firstName, setFirstName] = useState(user.firstName);
  const [lastName, setLastName] = useState(user.lastName);
  const [error, setError] = useState<ApiError | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const result = await apiFetch(`/users/${user.id}`, {
      method: 'PATCH',
      body: { firstName, lastName },
    });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    toast.success('Identité mise à jour.');
    onDone();
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Modifier l’identité">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Prénom *"
            value={firstName}
            error={fieldError(error, 'firstName')}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <Field
            label="Nom *"
            value={lastName}
            error={fieldError(error, 'lastName')}
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>
        {error && !error.details && <Alert tone="error">{error.message}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" loading={saving}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

'use client';

import type { PaginatedResult } from '@educore/validation';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { DateDisplay } from '@/components/ui/display';
import { Pagination } from '@/components/ui/pagination';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

interface Grant {
  id: string;
  user: { email: string; firstName: string; lastName: string };
  reason: string;
  startsAt: string;
  expiresAt: string;
  revokedAt: string | null;
  active: boolean;
}

/**
 * Accès exceptionnels du Super Admin à l'établissement (PRD §3.1) : motif, durée, état.
 * La direction les voit tous et peut révoquer un accès en cours.
 */
export function ExceptionalAccessList() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<PaginatedResult<Grant>>(
    `/exceptional-access?page=${page}&pageSize=20`,
  );
  const [revoking, setRevoking] = useState<Grant | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function revoke(grant: Grant) {
    setBusy(true);
    const result = await apiFetch(`/exceptional-access/${grant.id}/revoke`, { method: 'POST' });
    setBusy(false);
    setRevoking(null);
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success('Accès révoqué.');
    reload();
  }

  return (
    <Card
      title="Accès exceptionnels"
      description="L’équipe EDUCORE ne lit les données de l’établissement qu’avec un accès motivé, limité dans le temps et en lecture seule. Vous êtes prévenu(e) par e-mail à chaque ouverture."
    >
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data && data.data.length === 0 ? (
        <EmptyState title="Aucun accès" icon={<ShieldAlert className="size-5" />}>
          L’équipe EDUCORE n’a jamais consulté les données de l’établissement.
        </EmptyState>
      ) : data ? (
        <div className="space-y-4">
          <Table>
            <THead>
              <tr>
                <Th>Ouvert le</Th>
                <Th>Par</Th>
                <Th>Motif</Th>
                <Th>Jusqu’au</Th>
                <Th>État</Th>
                <Th />
              </tr>
            </THead>
            <tbody>
              {data.data.map((g) => (
                <Tr key={g.id}>
                  <Td>
                    <DateDisplay value={g.startsAt} withTime />
                  </Td>
                  <Td>
                    {`${g.user.firstName} ${g.user.lastName}`.trim()}
                    <p className="text-xs text-muted">{g.user.email}</p>
                  </Td>
                  <Td className="max-w-md">{g.reason}</Td>
                  <Td>
                    <DateDisplay value={g.expiresAt} withTime />
                  </Td>
                  <Td>
                    {g.active ? (
                      <Badge tone="warning">En cours</Badge>
                    ) : g.revokedAt ? (
                      <Badge tone="danger">Révoqué</Badge>
                    ) : (
                      <Badge>Expiré</Badge>
                    )}
                  </Td>
                  <Td align="right">
                    {g.active && (
                      <Button variant="danger" size="sm" onClick={() => setRevoking(g)}>
                        Révoquer
                      </Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={data.meta} onPage={setPage} unit="accès" />
        </div>
      ) : null}
      <ConfirmDialog
        open={revoking !== null}
        title="Révoquer l’accès"
        message="L’équipe EDUCORE perd immédiatement l’accès aux données de l’établissement."
        confirmLabel="Révoquer"
        danger
        loading={busy}
        onConfirm={() => revoking && void revoke(revoking)}
        onClose={() => setRevoking(null)}
      />
    </Card>
  );
}

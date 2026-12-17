'use client';

import type { PaginatedResult, SecurityLogRow } from '@educore/validation';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { DateDisplay } from '@/components/ui/display';
import { Field } from '@/components/ui/field';
import { Pagination } from '@/components/ui/pagination';
import { Card, EmptyState, LoadError, Loading } from '@/components/ui/states';
import { Table, Td, Th, THead, Tr } from '@/components/ui/table';
import { useApi } from '@/lib/use-api';

/**
 * Journal de sécurité de la plateforme : opérations du Super Admin, connexions et refus hors établissement.
 * Aucun « avant / après » : rien du contenu des établissements n'apparaît ici.
 */
export function SecurityLog() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const params = new URLSearchParams({ page: String(page), pageSize: '50' });
  if (search) params.set('q', search);
  const { data, error, loading, reload } = useApi<PaginatedResult<SecurityLogRow>>(
    `/platform/security-logs?${params.toString()}`,
  );

  return (
    <Card
      title="Journal de sécurité"
      description="Les entrées ne peuvent être ni modifiées ni supprimées."
    >
      <form
        className="mb-4 w-full sm:w-80"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <Field
          label="Filtrer par action"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ex. auth.login ou platform.institution"
          leading={<Search className="size-4" />}
        />
      </form>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data && data.data.length === 0 ? (
        <EmptyState title="Aucune entrée">Aucune opération ne correspond à ce filtre.</EmptyState>
      ) : data ? (
        <div className="space-y-4">
          <Table>
            <THead>
              <tr>
                <Th>Date</Th>
                <Th>Action</Th>
                <Th>Auteur</Th>
                <Th>Établissement</Th>
                <Th>Adresse IP</Th>
              </tr>
            </THead>
            <tbody>
              {data.data.map((r) => (
                <Tr key={r.id}>
                  <Td>
                    <DateDisplay value={r.at} withTime />
                  </Td>
                  <Td className="font-mono text-xs">{r.action}</Td>
                  <Td>{r.actor ?? <span className="text-muted">—</span>}</Td>
                  <Td>{r.institution ?? <span className="text-muted">—</span>}</Td>
                  <Td className="font-mono text-xs">{r.ip ?? '—'}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination meta={data.meta} onPage={setPage} unit="entrée(s)" />
        </div>
      ) : null}
    </Card>
  );
}

import type { PaginatedResult } from '@educore/validation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/states';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { serverApi } from '@/lib/session';

export const metadata: Metadata = { title: 'Journal d’audit' };

interface AuditRow {
  id: string;
  createdAt: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ip: string | null;
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Dakar',
  dateStyle: 'short',
  timeStyle: 'medium',
});

/** Journal d'audit de l'établissement actif : permission audit.log.read vérifiée par l'API. */
export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { page = '1', q = '' } = await searchParams;
  const params = new URLSearchParams({ page, pageSize: '25', ...(q ? { q } : {}) });
  const result = await serverApi<PaginatedResult<AuditRow>>(`/audit-logs?${params.toString()}`);

  const link = (p: number) =>
    `/journal-audit?${new URLSearchParams({ page: String(p), ...(q ? { q } : {}) }).toString()}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Journal d’audit"
        description="Opérations sensibles de l’établissement : qui, quoi, quand. Les entrées ne peuvent être ni modifiées ni supprimées."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Journal d’audit' }]}
      />
      <form className="flex gap-2" action="/journal-audit">
        <input
          name="q"
          defaultValue={q}
          placeholder="Rechercher une action ou un type d’élément…"
          className="h-10 flex-1 rounded-lg border border-line bg-white px-3 text-sm shadow-sm"
          aria-label="Rechercher"
        />
        <button
          type="submit"
          className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-white shadow-sm hover:bg-primary/90"
        >
          Rechercher
        </button>
      </form>

      {!result.ok ? (
        <Alert tone="error">{result.message}</Alert>
      ) : result.data.data.length === 0 ? (
        <Alert tone="info">Aucune opération enregistrée{q ? ' pour cette recherche' : ''}.</Alert>
      ) : (
        <>
          <Card>
            <Table>
              <THead>
                <Tr>
                  <Th>Date</Th>
                  <Th>Action</Th>
                  <Th>Élément</Th>
                  <Th>Auteur</Th>
                  <Th>Adresse IP</Th>
                </Tr>
              </THead>
              <tbody>
                {result.data.data.map((row) => (
                  <Tr key={row.id}>
                    <Td className="whitespace-nowrap">
                      {dateFormat.format(new Date(row.createdAt))}
                    </Td>
                    <Td className="font-mono text-xs">{row.action}</Td>
                    <Td>
                      {row.entityType}
                      {row.entityId && (
                        <span className="block font-mono text-xs text-muted">{row.entityId}</span>
                      )}
                    </Td>
                    <Td className="font-mono text-xs text-muted">{row.actorUserId ?? '—'}</Td>
                    <Td className="text-muted">{row.ip ?? '—'}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
          <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
            <span className="text-muted">
              Page {result.data.meta.page} sur {Math.max(1, result.data.meta.totalPages)} ·{' '}
              {result.data.meta.total} opération(s)
            </span>
            <span className="flex gap-3">
              {result.data.meta.page > 1 && (
                <Link
                  href={link(result.data.meta.page - 1)}
                  className="text-primary hover:underline"
                >
                  Précédente
                </Link>
              )}
              {result.data.meta.page < result.data.meta.totalPages && (
                <Link
                  href={link(result.data.meta.page + 1)}
                  className="text-primary hover:underline"
                >
                  Suivante
                </Link>
              )}
            </span>
          </nav>
        </>
      )}
    </div>
  );
}

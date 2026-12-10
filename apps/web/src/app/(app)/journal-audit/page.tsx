import type { PaginatedResult } from '@educore/validation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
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
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-navy">Journal d’audit</h1>
      <form className="flex gap-2" action="/journal-audit">
        <input
          name="q"
          defaultValue={q}
          placeholder="Rechercher une action ou un type d’élément…"
          className="h-10 flex-1 rounded-md border bg-white px-3 text-sm"
          aria-label="Rechercher"
        />
        <button
          type="submit"
          className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-white"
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
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm ring-1 ring-black/5">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Date</th>
                  <th className="px-4 py-2 font-medium">Action</th>
                  <th className="px-4 py-2 font-medium">Élément</th>
                  <th className="px-4 py-2 font-medium">Auteur</th>
                  <th className="px-4 py-2 font-medium">Adresse IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.data.data.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-4 py-2">
                      {dateFormat.format(new Date(row.createdAt))}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs">{row.action}</td>
                    <td className="px-4 py-2">
                      {row.entityType}
                      {row.entityId && (
                        <span className="block font-mono text-xs text-muted">{row.entityId}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 font-mono text-xs text-muted">
                      {row.actorUserId ?? '—'}
                    </td>
                    <td className="px-4 py-2 text-muted">{row.ip ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

import type { PaginatedResult } from '@educore/validation';

export function Pagination({
  meta,
  onPage,
  unit,
}: {
  meta: PaginatedResult<unknown>['meta'];
  onPage: (page: number) => void;
  unit: string;
}) {
  return (
    <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
      <span className="text-muted">
        Page {meta.page} sur {Math.max(1, meta.totalPages)} · {meta.total} {unit}
      </span>
      <span className="flex gap-3">
        <button
          type="button"
          className="py-2 text-primary hover:underline disabled:text-muted disabled:no-underline"
          disabled={meta.page <= 1}
          onClick={() => onPage(meta.page - 1)}
        >
          Précédente
        </button>
        <button
          type="button"
          className="py-2 text-primary hover:underline disabled:text-muted disabled:no-underline"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPage(meta.page + 1)}
        >
          Suivante
        </button>
      </span>
    </nav>
  );
}

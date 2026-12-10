/** Format standard des erreurs de l'API (CLAUDE.md §6) : { error: { code, message, details } }. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

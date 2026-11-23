/**
 * Escapa caracteres curinga (`%`, `_`, `\`) para uso seguro em cláusulas SQL `LIKE` / `ILIKE`.
 */
export function escaparLike(termo: string): string {
  return termo.replace(/[\\%_]/g, "\\$&");
}

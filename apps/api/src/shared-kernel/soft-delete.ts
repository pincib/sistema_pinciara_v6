import { type Kysely, sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";

export type NomeTabelaComDeletadoEm = "usuarios";

function referenciaTabelaSegura(tabela: string) {
  if (!/^[a-z][a-z0-9_]*$/.test(tabela)) {
    throw new Error(`Nome de tabela inválido: ${tabela}`);
  }
  return sql.table(`public.${tabela}`);
}

export async function marcarComoDeletado(
  tx: Transaction<BancoDados>,
  tabela: string,
  id: number | string,
): Promise<boolean> {
  const res = await sql`
    UPDATE ${referenciaTabelaSegura(tabela)}
    SET deletado_em = now()
    WHERE id = ${id} AND deletado_em IS NULL
  `.execute(tx);
  return (res.numAffectedRows ?? 0n) > 0n;
}

export async function restaurarRegistroDeletado(
  tx: Transaction<BancoDados>,
  tabela: string,
  id: number | string,
): Promise<boolean> {
  const res = await sql`
    UPDATE ${referenciaTabelaSegura(tabela)}
    SET deletado_em = NULL
    WHERE id = ${id} AND deletado_em IS NOT NULL
  `.execute(tx);
  return (res.numAffectedRows ?? 0n) > 0n;
}

export async function purgarRegistroDefinitivo(
  tx: Transaction<BancoDados>,
  tabela: string,
  id: number | string,
): Promise<boolean> {
  const res = await sql`
    DELETE FROM ${referenciaTabelaSegura(tabela)}
    WHERE id = ${id} AND deletado_em IS NOT NULL
  `.execute(tx);
  return (res.numAffectedRows ?? 0n) > 0n;
}

export async function contarDeletadosTabela(
  db: Kysely<BancoDados> | Transaction<BancoDados>,
  tabela: string,
): Promise<number> {
  const res = await sql<{ total: number }>`
    SELECT count(*)::int AS total
    FROM ${referenciaTabelaSegura(tabela)}
    WHERE deletado_em IS NOT NULL
  `.execute(db);
  return res.rows[0]?.total ?? 0;
}

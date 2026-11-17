import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { BancoDados } from "../../db/types.js";

let parsersConfigurados = false;

/**
 * Garante int8 (OID 20) como bigint nativo (nunca number) e date (OID 1082) como string ISO YYYY-MM-DD.
 */
export function configurarParsersPg(): void {
  if (parsersConfigurados) {
    return;
  }
  pg.types.setTypeParser(20, (valor: string) => BigInt(valor));
  pg.types.setTypeParser(1082, (valor: string) => valor);
  parsersConfigurados = true;
}

export interface ConexaoBanco {
  db: Kysely<BancoDados>;
  pool: pg.Pool;
}

export function criarBanco(connectionString: string): ConexaoBanco {
  configurarParsersPg();
  const pool = new pg.Pool({
    connectionString,
    options: "-c search_path=public",
  });
  const db = new Kysely<BancoDados>({
    dialect: new PostgresDialect({ pool }),
  });
  return { db, pool };
}

export async function fecharPool(db: Kysely<BancoDados>, _pool?: pg.Pool): Promise<void> {
  await db.destroy();
}

export function obterUrlBancoApp(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL não configurada");
  }
  return url;
}

export function obterUrlBancoMigracao(): string {
  const url = process.env.DATABASE_URL_MIGRACAO?.trim() || process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL_MIGRACAO não configurada");
  }
  return url;
}

export function obterUrlBancoTeste(): string {
  const url = process.env.DATABASE_URL_TEST?.trim();
  if (!url) {
    throw new Error("DATABASE_URL_TEST não configurada");
  }
  return url;
}

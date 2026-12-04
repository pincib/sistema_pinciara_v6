import { Kysely, PostgresDialect, type Transaction } from "kysely";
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

const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function ehHostLocal(connectionString: string): boolean {
  try {
    const host = new URL(connectionString).hostname.toLowerCase();
    return HOSTS_LOCAIS.has(host);
  } catch {
    return false;
  }
}

export function mascararUrlBanco(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    const porta = url.port || "5432";
    const banco = url.pathname.replace(/^\/+/, "") || "(sem-banco)";
    return `${url.hostname}:${porta}/${banco}`;
  } catch {
    return "(url-invalida)";
  }
}

export function exigirBancoLocalOuConfirmado(
  connectionString: string,
  opcoes?: { argv?: readonly string[]; env?: NodeJS.ProcessEnv },
): void {
  if (ehHostLocal(connectionString)) {
    return;
  }
  const argv = opcoes?.argv ?? process.argv;
  const env = opcoes?.env ?? process.env;
  const confirmadoPorFlag = argv.includes("--producao");
  const confirmadoPorEnv = env.PERMITIR_BANCO_REMOTO?.trim().toLowerCase() === "true";
  if (confirmadoPorFlag || confirmadoPorEnv) {
    return;
  }
  throw new Error(
    `Operação bloqueada: banco remoto detectado (${mascararUrlBanco(connectionString)}). Passe --producao ou defina PERMITIR_BANCO_REMOTO=true para confirmar.`,
  );
}

export function criarOpcoesPool(
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): pg.PoolConfig {
  const maxEnv = Number.parseInt(env.DB_POOL_MAX ?? "", 10);
  const max = Number.isInteger(maxEnv) && maxEnv > 0 ? maxEnv : env.VERCEL ? 3 : 10;
  const sslEnv = env.DB_SSL?.trim().toLowerCase();
  const usarSsl =
    sslEnv === "true" ||
    (sslEnv !== "false" && env.NODE_ENV === "production" && !ehHostLocal(connectionString));

  return {
    connectionString,
    max,
    idleTimeoutMillis: env.VERCEL ? 10_000 : 30_000,
    connectionTimeoutMillis: 5_000,
    ...(usarSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

export function criarBanco(connectionString: string): ConexaoBanco {
  configurarParsersPg();
  const pool = new pg.Pool(criarOpcoesPool(connectionString));
  const db = new Kysely<BancoDados>({
    dialect: new PostgresDialect({ pool }),
  });
  return { db, pool };
}

export function escaparLike(termo: string): string {
  return termo.replace(/[\\%_]/g, "\\$&");
}

export async function fecharPool(db: Kysely<BancoDados>, _pool?: pg.Pool): Promise<void> {
  await db.destroy();
}

const CODIGOS_RETRY_PG = new Set(["40001", "40P01"]);

function extrairCodigoPg(erro: unknown, visitados = new Set<unknown>()): string | null {
  if (typeof erro !== "object" || erro === null || visitados.has(erro)) {
    return null;
  }
  visitados.add(erro);
  const e = erro as { code?: unknown; cause?: unknown };
  if (typeof e.code === "string") {
    return e.code;
  }
  return extrairCodigoPg(e.cause, visitados);
}

export async function executarTransacaoComRetry<T>(
  db: Kysely<BancoDados>,
  fn: (tx: Transaction<BancoDados>) => Promise<T>,
  opcoes: { maxTentativas?: number; atrasoBaseMs?: number } = {},
): Promise<T> {
  const maxTentativas = opcoes.maxTentativas ?? 3;
  const atrasoBaseMs = opcoes.atrasoBaseMs ?? 25;
  let tentativa = 0;

  while (true) {
    tentativa += 1;
    try {
      return await db.transaction().execute(fn);
    } catch (erro) {
      const codigo = extrairCodigoPg(erro);
      if (!codigo || !CODIGOS_RETRY_PG.has(codigo) || tentativa >= maxTentativas) {
        throw erro;
      }
      await new Promise((resolve) => setTimeout(resolve, atrasoBaseMs * tentativa));
    }
  }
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

import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Kysely } from "kysely";
import {
  type Migration,
  type MigrationProvider,
  type MigrationResultSet,
  Migrator,
} from "kysely/migration";
import type { BancoDados } from "./types.js";

const DIRETORIO_MIGRACOES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
);

const REGEX_MIGRACAO = /^\d{4}_.+\.(ts|js)$/;

const provedorMigracoes: MigrationProvider = {
  async getMigrations(): Promise<Record<string, Migration>> {
    const arquivos = (await fs.readdir(DIRETORIO_MIGRACOES))
      .filter(
        (nome) => REGEX_MIGRACAO.test(nome) && !nome.endsWith(".d.ts") && !nome.includes(".test."),
      )
      .sort();

    const migracoes: Record<string, Migration> = {};
    for (const nome of arquivos) {
      const chave = nome.replace(/\.(ts|js)$/, "");
      const urlModulo = pathToFileURL(path.join(DIRETORIO_MIGRACOES, nome)).href;
      const modulo = (await import(urlModulo)) as Migration;
      migracoes[chave] = modulo;
    }
    return migracoes;
  },
};

export function criarMigrador(db: Kysely<BancoDados>): Migrator {
  return new Migrator({
    db,
    provider: provedorMigracoes,
  });
}

function garantirSemErro(resultado: MigrationResultSet): void {
  if (resultado.error) {
    throw resultado.error instanceof Error ? resultado.error : new Error(String(resultado.error));
  }
}

export async function migrarAteUltima(db: Kysely<BancoDados>): Promise<MigrationResultSet> {
  const migrador = criarMigrador(db);
  const resultado = await migrador.migrateToLatest();
  garantirSemErro(resultado);
  return resultado;
}

export async function reverterUltimaMigracao(
  db: Kysely<BancoDados>,
  ambiente: string = process.env.NODE_ENV ?? "development",
): Promise<MigrationResultSet> {
  if (ambiente === "production") {
    throw new Error("Reverter migração é proibido em produção");
  }
  const migrador = criarMigrador(db);
  const resultado = await migrador.migrateDown();
  garantirSemErro(resultado);
  return resultado;
}

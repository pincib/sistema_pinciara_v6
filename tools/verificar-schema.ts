import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { migrarAteUltima, reverterUltimaMigracao } from "../apps/api/db/migrador.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../apps/api/src/shared-kernel/banco.js";

function carregarEnv(): void {
  const raiz = resolve(process.cwd(), "../../.env");
  const atual = resolve(process.cwd(), ".env");
  const caminho = existsSync(raiz) ? raiz : atual;
  if (existsSync(caminho) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(caminho);
  }
}

function capturarSchemaOnly(urlBanco: string): string {
  const u = new URL(urlBanco);
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (u.password) {
    env.PGPASSWORD = decodeURIComponent(u.password);
  }
  const args = [
    "--schema-only",
    "--no-owner",
    "--no-privileges",
    "--schema=public",
    "-h",
    u.hostname,
    "-p",
    u.port || "5432",
    "-U",
    decodeURIComponent(u.username),
    "-d",
    u.pathname.replace(/^\//, ""),
  ];
  try {
    return execFileSync("pg_dump", args, { encoding: "utf8", env });
  } catch {
    const container = process.env.DEV_DOCKER_CONTAINER?.trim() || "pinciara_v6_postgres";
    const dockerArgs = [
      "exec",
      ...(env.PGPASSWORD ? ["-e", `PGPASSWORD=${env.PGPASSWORD}`] : []),
      container,
      "pg_dump",
      "--schema-only",
      "--no-owner",
      "--no-privileges",
      "--schema=public",
      "-U",
      decodeURIComponent(u.username),
      "-d",
      u.pathname.replace(/^\//, ""),
    ];
    return execFileSync("docker", dockerArgs, { encoding: "utf8" });
  }
}

function normalizarSchemaDump(dump: string): string {
  return dump
    .split(/\r?\n/)
    .filter((linha) => {
      const t = linha.trim();
      return (
        t.length > 0 &&
        !t.startsWith("--") &&
        !t.startsWith("\\restrict") &&
        !t.startsWith("\\unrestrict")
      );
    })
    .join("\n");
}

async function main(): Promise<void> {
  carregarEnv();
  const url = obterUrlBancoTeste();
  const { db, pool } = criarBanco(url);
  try {
    await pool.query("DROP SCHEMA IF EXISTS public CASCADE");
    await pool.query("CREATE SCHEMA public");
    await migrarAteUltima(db);
    const schemaZero = normalizarSchemaDump(capturarSchemaOnly(url));

    await reverterUltimaMigracao(db);
    await migrarAteUltima(db);
    const schemaReaplicado = normalizarSchemaDump(capturarSchemaOnly(url));

    if (schemaZero !== schemaReaplicado) {
      console.error("Divergência de schema detectada entre migração do zero e reaplicação.");
      process.exit(1);
    }
    console.log(
      "check:schema: pg_dump --schema-only idêntico entre migração do zero e reaplicação.",
    );
  } finally {
    await fecharPool(db, pool);
  }
}

void main();

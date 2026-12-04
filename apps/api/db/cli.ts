import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  criarBanco,
  exigirBancoLocalOuConfirmado,
  fecharPool,
  obterUrlBancoMigracao,
  obterUrlBancoTeste,
} from "../src/shared-kernel/banco.ts";
import { migrarAteUltima, reverterUltimaMigracao } from "./migrador.ts";

function carregarEnv(): void {
  const candidatos = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")];
  for (const caminho of candidatos) {
    if (existsSync(caminho) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(caminho);
      return;
    }
  }
}

carregarEnv();

const acao = process.argv[2];
const alvoTeste = process.argv.includes("--teste");
const url = alvoTeste ? obterUrlBancoTeste() : obterUrlBancoMigracao();
if (!alvoTeste) {
  exigirBancoLocalOuConfirmado(url);
}
const { db, pool } = criarBanco(url);

try {
  if (acao === "migrar") {
    const res = await migrarAteUltima(db);
    const executadas = (res.results ?? [])
      .filter((r) => r.status === "Success")
      .map((r) => r.migrationName);
    console.log(
      executadas.length > 0
        ? `Migrações aplicadas: ${executadas.join(", ")}`
        : "Banco já está na última migração.",
    );
  } else if (acao === "desfazer") {
    const res = await reverterUltimaMigracao(db);
    const revertidas = (res.results ?? [])
      .filter((r) => r.status === "Success")
      .map((r) => r.migrationName);
    console.log(
      revertidas.length > 0
        ? `Migração revertida: ${revertidas.join(", ")}`
        : "Nenhuma migração para reverter.",
    );
  } else {
    throw new Error("Uso: cli.ts <migrar|desfazer> [--teste]");
  }
} finally {
  await fecharPool(db, pool);
}

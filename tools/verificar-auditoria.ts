import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { verificarCadeiaAuditoria } from "../apps/api/src/nucleo/auditoria/auditoria.hash.ts";
import { criarBanco, fecharPool, obterUrlBancoApp } from "../apps/api/src/shared-kernel/banco.ts";
import { exigirBancoLocalOuConfirmado } from "./db-env.ts";

function carregarEnv(): void {
  const candidatos = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")];
  for (const caminho of candidatos) {
    if (existsSync(caminho) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(caminho);
      break;
    }
  }
}

async function main(): Promise<void> {
  carregarEnv();
  const url = obterUrlBancoApp();
  exigirBancoLocalOuConfirmado(url);
  const { db, pool } = criarBanco(url);
  try {
    const resultado = await verificarCadeiaAuditoria(db);
    if (resultado.integra) {
      console.log(`Cadeia de auditoria íntegra (${resultado.total} registro(s)).`);
      return;
    }
    console.error(
      `Falha de integridade na cadeia de auditoria no registro id=${String(resultado.primeiroErroId ?? "desconhecido")}: ${resultado.motivo ?? "hash divergente"}`,
    );
    process.exitCode = 1;
  } finally {
    await fecharPool(db, pool);
  }
}

await main();

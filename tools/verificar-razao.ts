import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { verificarCadeiaRazao } from "../apps/api/src/financeiro/razao/razao.hash.ts";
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
    const resultado = await verificarCadeiaRazao(db);
    if (resultado.integra) {
      console.log(
        `Cadeia do razão íntegra (${resultado.total} lançamento(s), saldo final ${resultado.saldo_final_centavos} centavos).`,
      );
      return;
    }
    console.error(
      `Falha de integridade no razão na seq=${String(resultado.primeiroErroSeq ?? "desconhecida")}: ${resultado.motivo ?? "hash divergente"}`,
    );
    process.exitCode = 1;
  } finally {
    await fecharPool(db, pool);
  }
}

await main();

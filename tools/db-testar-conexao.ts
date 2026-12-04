import { Client } from "pg";
import { garantirBancoTeste } from "./db-criar-teste.ts";
import { carregarEnvLocal, exigirBancoLocalOuConfirmado, exigirEnv } from "./db-env.ts";

async function testarUrl(rotulo: string, connectionString: string): Promise<void> {
  const cliente = new Client({ connectionString });
  await cliente.connect();
  try {
    const res = await cliente.query<{ banco: string; versao: string }>(
      "SELECT current_database() AS banco, version() AS versao",
    );
    const linha = res.rows[0];
    console.log(`[OK] ${rotulo}: ${linha?.banco ?? "desconhecido"}`);
  } finally {
    await cliente.end();
  }
}

carregarEnvLocal();
const urlDev = exigirEnv("DATABASE_URL");
const urlTest = exigirEnv("DATABASE_URL_TEST");
exigirBancoLocalOuConfirmado(urlDev);
exigirBancoLocalOuConfirmado(urlTest);

await garantirBancoTeste("pinciara_test");
await testarUrl("pinciara_dev", urlDev);
await testarUrl("pinciara_test", urlTest);

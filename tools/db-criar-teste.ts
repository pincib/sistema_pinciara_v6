import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { carregarEnvLocal, exigirBancoLocalOuConfirmado, exigirEnv } from "./db-env.ts";

const REGEX_NOME_BANCO = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export async function garantirBancoTeste(nomeBanco: string = "pinciara_test"): Promise<boolean> {
  if (!REGEX_NOME_BANCO.test(nomeBanco)) {
    throw new Error(`Nome de banco inválido: ${nomeBanco}`);
  }
  carregarEnvLocal();
  const urlTeste = process.env.DATABASE_URL_TEST?.trim();
  let urlBase: string;
  if (urlTeste) {
    const urlManutencao = new URL(urlTeste);
    urlManutencao.pathname = "/postgres";
    urlBase = urlManutencao.toString();
  } else {
    urlBase = process.env.DATABASE_URL_MIGRACAO?.trim() || exigirEnv("DATABASE_URL");
  }
  exigirBancoLocalOuConfirmado(urlBase);
  const cliente = new Client({ connectionString: urlBase });
  await cliente.connect();
  try {
    const existe = await cliente.query<{ existe: number }>(
      "SELECT 1 AS existe FROM pg_database WHERE datname = $1",
      [nomeBanco],
    );
    if (existe.rowCount === 0) {
      await cliente.query(`CREATE DATABASE "${nomeBanco}"`);
      return true;
    }
    return false;
  } finally {
    await cliente.end();
  }
}

const ehExecucaoDireta =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (ehExecucaoDireta) {
  const nome = process.argv[2] ?? "pinciara_test";
  const criado = await garantirBancoTeste(nome);
  console.log(criado ? `Banco ${nome} criado.` : `Banco ${nome} já existe.`);
}

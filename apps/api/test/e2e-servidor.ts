import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "kysely";
import pg from "pg";
import { migrarAteUltima } from "../db/migrador.js";
import { criarAplicacaoNest } from "../src/app.factory.js";
import { criarPrimeiroGestor } from "../src/nucleo/usuarios/criar-gestor.js";
import { criarBanco, fecharPool, obterUrlBancoTeste } from "../src/shared-kernel/banco.js";

function carregarEnvRaiz(): void {
  for (const candidato of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
    if (existsSync(candidato) && typeof process.loadEnvFile === "function") {
      process.loadEnvFile(candidato);
      return;
    }
  }
}

async function garantirBancoE2e(urlBase: string): Promise<void> {
  const cliente = new pg.Client({ connectionString: urlBase });
  await cliente.connect();
  try {
    const res = await cliente.query(
      "SELECT 1 AS ok FROM pg_database WHERE datname = 'pinciara_test'",
    );
    if (res.rowCount === 0) {
      await cliente.query('CREATE DATABASE "pinciara_test"');
    }
  } finally {
    await cliente.end();
  }
}

async function iniciar(): Promise<void> {
  carregarEnvRaiz();

  const urlAdmin = process.env.DATABASE_URL_MIGRACAO?.trim() || process.env.DATABASE_URL?.trim();
  if (urlAdmin) {
    await garantirBancoE2e(urlAdmin);
  }

  const urlTeste = obterUrlBancoTeste();
  process.env.DATABASE_URL = urlTeste;
  process.env.DATABASE_URL_MIGRACAO = urlTeste;
  process.env.NODE_ENV = "test";
  const porta = Number.parseInt(process.env.E2E_PORTA_API ?? "3011", 10);

  const { db, pool } = criarBanco(urlTeste);
  try {
    await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
    await sql`CREATE SCHEMA public`.execute(db);
    await migrarAteUltima(db);
    await criarPrimeiroGestor(db, {
      nome: "Maria Gestora",
      email: "gestor.e2e@pinciara.local",
      senha: "SenhaForteE2e1!",
    });
  } finally {
    await fecharPool(db, pool);
  }

  const app = await criarAplicacaoNest();
  await app.listen(porta, "127.0.0.1");
  console.log(`E2E API real escutando em http://127.0.0.1:${porta}`);
}

await iniciar();

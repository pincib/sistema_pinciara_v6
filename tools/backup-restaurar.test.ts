import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  contarLinhasTabelasPublic,
  executarBackupLocal,
  executarRestauracaoLocal,
} from "./backup-lib.ts";
import { carregarEnvLocal, exigirEnv } from "./db-env.ts";

carregarEnvLocal();

function construirUrlBanco(urlBase: string, nomeBanco: string): string {
  const url = new URL(urlBase);
  url.pathname = `/${nomeBanco}`;
  return url.toString();
}

async function recriarBancoVazio(urlAdmin: string, nomeBanco: string): Promise<void> {
  const client = new Client({ connectionString: urlAdmin });
  await client.connect();
  try {
    await client.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [nomeBanco],
    );
    await client.query(`DROP DATABASE IF EXISTS "${nomeBanco}"`);
    await client.query(`CREATE DATABASE "${nomeBanco}"`);
  } finally {
    await client.end();
  }
}

async function droparBancoSeExistir(urlAdmin: string, nomeBanco: string): Promise<void> {
  const client = new Client({ connectionString: urlAdmin });
  await client.connect();
  try {
    await client.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [nomeBanco],
    );
    await client.query(`DROP DATABASE IF EXISTS "${nomeBanco}"`);
  } finally {
    await client.end();
  }
}

describe("1.8 backup e restauração local", () => {
  const urlBase =
    process.env.DATABASE_URL_TEST?.trim() ||
    process.env.DATABASE_URL_MIGRACAO?.trim() ||
    exigirEnv("DATABASE_URL");
  const nomeOrig = "pinciara_bk_orig";
  const nomeDest = "pinciara_bk_dest";
  const urlOrig = construirUrlBanco(urlBase, nomeOrig);
  const urlDest = construirUrlBanco(urlBase, nomeDest);
  const arquivoBackup = resolve(process.cwd(), "var/backups/teste-1-8.dump");

  beforeAll(async () => {
    await recriarBancoVazio(urlBase, nomeOrig);
    await recriarBancoVazio(urlBase, nomeDest);

    execFileSync("node", ["apps/api/db/cli.ts", "migrar"], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL_MIGRACAO: urlOrig, DATABASE_URL: urlOrig },
      stdio: "pipe",
    });

    const c = new Client({ connectionString: urlOrig });
    await c.connect();
    try {
      await c.query(
        `INSERT INTO public.usuarios (nome, email, perfil, senha_hash, ativo, trocar_senha)
         VALUES ('Gestor Backup', 'gestor@bk.local', 'gestor', '$argon2id$v=19$m=19456,t=2,p=1$fake$hash', true, false)`,
      );
      await c.query(
        `INSERT INTO public.campos_personalizados (tipo_registro, chave, rotulo, tipo_campo, obrigatorio)
         VALUES ('imovel', 'obs_backup', 'Obs Backup', 'texto', false)`,
      );
    } finally {
      await c.end();
    }
  }, 90000);

  afterAll(async () => {
    if (existsSync(arquivoBackup)) {
      rmSync(arquivoBackup, { force: true });
    }
    await droparBancoSeExistir(urlBase, nomeOrig);
    await droparBancoSeExistir(urlBase, nomeDest);
  }, 90000);

  it("gera dump em formato custom, restaura em banco vazio reproduzindo contagens e recusa sobrescrever sem --forcar", async () => {
    const contagensAntes = await contarLinhasTabelasPublic(urlOrig);
    expect(contagensAntes.usuarios).toBe(1);
    expect(contagensAntes.listas_sistema).toBeGreaterThanOrEqual(24);
    expect(contagensAntes.campos_personalizados).toBeGreaterThanOrEqual(5);

    const backup = await executarBackupLocal({
      databaseUrl: urlOrig,
      caminhoArquivo: arquivoBackup,
    });
    expect(existsSync(backup.caminhoArquivo)).toBe(true);
    expect(backup.tamanhoBytes).toBeGreaterThan(1000);

    await executarRestauracaoLocal({
      databaseUrl: urlDest,
      caminhoArquivo: backup.caminhoArquivo,
      forcar: false,
    });

    const contagensDepois = await contarLinhasTabelasPublic(urlDest);
    expect(contagensDepois).toEqual(contagensAntes);

    await expect(
      executarRestauracaoLocal({
        databaseUrl: urlDest,
        caminhoArquivo: backup.caminhoArquivo,
        forcar: false,
      }),
    ).rejects.toThrow(/--forcar|não está vazio/i);

    await executarRestauracaoLocal({
      databaseUrl: urlDest,
      caminhoArquivo: backup.caminhoArquivo,
      forcar: true,
    });

    const contagensForcado = await contarLinhasTabelasPublic(urlDest);
    expect(contagensForcado).toEqual(contagensAntes);
  }, 90000);
});

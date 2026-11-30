import { execFileSync, spawnSync } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Client } from "pg";
import { carregarEnvLocal, exigirEnv } from "./db-env.ts";

const NOME_CONTAINER_PADRAO = "pinciara_v6_postgres";
const CABECALHO_BACKUP_CRIPTO = Buffer.from("PINC_ENC_V1", "ascii");
const TAMANHO_SALT = 16;
const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;

function derivarChaveAes256(segredo: string, salt: Buffer): Buffer {
  if (segredo.trim().length < 16) {
    throw new Error("BACKUP_CHAVE_CRIPTOGRAFIA deve ter ao menos 16 caracteres.");
  }
  return scryptSync(segredo, salt, 32);
}

export function criptografarBackup(dados: Buffer, segredo: string): Buffer {
  const salt = randomBytes(TAMANHO_SALT);
  const iv = randomBytes(TAMANHO_IV);
  const chave = derivarChaveAes256(segredo, salt);
  const cipher = createCipheriv("aes-256-gcm", chave, iv);
  const cifrado = Buffer.concat([cipher.update(dados), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([CABECALHO_BACKUP_CRIPTO, salt, iv, tag, cifrado]);
}

export function ehBackupCriptografado(dados: Buffer): boolean {
  return (
    dados.length >= CABECALHO_BACKUP_CRIPTO.length + TAMANHO_SALT + TAMANHO_IV + TAMANHO_TAG &&
    dados.subarray(0, CABECALHO_BACKUP_CRIPTO.length).equals(CABECALHO_BACKUP_CRIPTO)
  );
}

export function descriptografarBackup(dados: Buffer, segredo: string): Buffer {
  if (!ehBackupCriptografado(dados)) {
    throw new Error("Arquivo não possui cabeçalho de backup criptografado válido.");
  }
  let offset = CABECALHO_BACKUP_CRIPTO.length;
  const salt = dados.subarray(offset, offset + TAMANHO_SALT);
  offset += TAMANHO_SALT;
  const iv = dados.subarray(offset, offset + TAMANHO_IV);
  offset += TAMANHO_IV;
  const tag = dados.subarray(offset, offset + TAMANHO_TAG);
  offset += TAMANHO_TAG;
  const cifrado = dados.subarray(offset);

  const chave = derivarChaveAes256(segredo, salt);
  const decipher = createDecipheriv("aes-256-gcm", chave, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(cifrado), decipher.final()]);
}

function resolverUrlBanco(urlExplicita?: string): string {
  if (urlExplicita?.trim()) {
    return urlExplicita.trim();
  }
  carregarEnvLocal();
  return process.env.DATABASE_URL_MIGRACAO?.trim() || exigirEnv("DATABASE_URL");
}

function comandoLocalDisponivel(comando: string): boolean {
  const res = spawnSync(comando, ["--version"], { stdio: "ignore" });
  return res.status === 0;
}

function dadosConexaoParaCli(urlString: string, dentroContainer: boolean) {
  const url = new URL(urlString);
  const host = dentroContainer ? "127.0.0.1" : url.hostname || "127.0.0.1";
  const port = dentroContainer ? "5432" : url.port || "5432";
  const database = url.pathname.replace(/^\//, "");
  const username = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  return { host, port, database, username, password };
}

function formatarCarimboArquivo(data: Date): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  const hora = String(data.getHours()).padStart(2, "0");
  const min = String(data.getMinutes()).padStart(2, "0");
  const seg = String(data.getSeconds()).padStart(2, "0");
  return `${ano}${mes}${dia}-${hora}${min}${seg}`;
}

function ehHostLocal(urlString: string): boolean {
  const host = new URL(urlString).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

function executarFerramentaPg(
  ferramenta: "pg_dump" | "pg_restore",
  urlString: string,
  argsExtras: string[],
  stdinBytes?: Buffer,
): Buffer {
  const temLocal = comandoLocalDisponivel(ferramenta);
  const dentroContainer = !temLocal && ehHostLocal(urlString);

  if (!temLocal && !dentroContainer) {
    throw new Error(
      `Utilitário '${ferramenta}' não encontrado no PATH para backup/restauração remota.`,
    );
  }

  const conn = dadosConexaoParaCli(urlString, dentroContainer);
  const argsBase = [
    "-h",
    conn.host,
    "-p",
    conn.port,
    "-U",
    conn.username,
    "-d",
    conn.database,
    ...argsExtras,
  ];

  const envFilho = { ...process.env, PGPASSWORD: conn.password };

  if (temLocal) {
    const out = execFileSync(ferramenta, argsBase, {
      env: envFilho,
      input: stdinBytes,
      maxBuffer: 256 * 1024 * 1024,
    });
    return Buffer.isBuffer(out) ? out : Buffer.from(out);
  }

  const container = process.env.DEV_DOCKER_CONTAINER?.trim() || NOME_CONTAINER_PADRAO;
  const out = execFileSync(
    "docker",
    ["exec", "-e", "PGPASSWORD", "-i", container, ferramenta, ...argsBase],
    {
      env: envFilho,
      input: stdinBytes,
      maxBuffer: 256 * 1024 * 1024,
    },
  );
  return Buffer.isBuffer(out) ? out : Buffer.from(out);
}

export async function executarBackupLocal(opcoes?: {
  databaseUrl?: string;
  caminhoArquivo?: string;
  chaveCriptografia?: string;
}): Promise<{ caminhoArquivo: string; tamanhoBytes: number; criptografado: boolean }> {
  const url = resolverUrlBanco(opcoes?.databaseUrl);
  const chave =
    opcoes?.chaveCriptografia?.trim() || process.env.BACKUP_CHAVE_CRIPTOGRAFIA?.trim() || "";
  if (process.env.NODE_ENV === "production" && !chave) {
    throw new Error(
      "BACKUP_CHAVE_CRIPTOGRAFIA é obrigatória em produção para criptografar backups contendo dados pessoais.",
    );
  }
  const criptografado = chave.length > 0;
  const diretorioPadrao = resolve(process.cwd(), "var/backups");
  const extensao = criptografado ? ".dump.enc" : ".dump";
  const nomePadrao = `pinciara-${formatarCarimboArquivo(new Date())}${extensao}`;
  const caminhoArquivo = opcoes?.caminhoArquivo
    ? resolve(process.cwd(), opcoes.caminhoArquivo)
    : resolve(diretorioPadrao, nomePadrao);

  mkdirSync(dirname(caminhoArquivo), { recursive: true, mode: 0o700 });

  const dumpBinario = executarFerramentaPg("pg_dump", url, [
    "-Fc",
    "--no-owner",
    "--no-privileges",
  ]);
  const saida = criptografado ? criptografarBackup(dumpBinario, chave) : dumpBinario;
  writeFileSync(caminhoArquivo, saida, { mode: 0o600 });

  return {
    caminhoArquivo,
    tamanhoBytes: statSync(caminhoArquivo).size,
    criptografado,
  };
}

export async function contarLinhasTabelasPublic(
  databaseUrl?: string,
): Promise<Record<string, number>> {
  const url = resolverUrlBanco(databaseUrl);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const tabelasRes = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name ASC`,
    );

    const contagens: Record<string, number> = {};
    for (const row of tabelasRes.rows) {
      const tabelaSegura = row.table_name.replace(/"/g, '""');
      const countRes = await client.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM public."${tabelaSegura}"`,
      );
      contagens[row.table_name] = countRes.rows[0]?.total ?? 0;
    }
    return contagens;
  } finally {
    await client.end();
  }
}

export async function executarRestauracaoLocal(opcoes: {
  caminhoArquivo: string;
  databaseUrl?: string;
  forcar?: boolean;
  chaveCriptografia?: string;
}): Promise<void> {
  const caminhoResolvido = resolve(process.cwd(), opcoes.caminhoArquivo);
  if (!existsSync(caminhoResolvido)) {
    throw new Error(`Arquivo de backup não encontrado: ${opcoes.caminhoArquivo}`);
  }

  const conteudoBruto = readFileSync(caminhoResolvido);
  let conteudo: Buffer = conteudoBruto;
  if (ehBackupCriptografado(conteudoBruto)) {
    const chave =
      opcoes.chaveCriptografia?.trim() || process.env.BACKUP_CHAVE_CRIPTOGRAFIA?.trim() || "";
    if (!chave) {
      throw new Error(
        "Este backup está criptografado. Defina BACKUP_CHAVE_CRIPTOGRAFIA para restaurá-lo.",
      );
    }
    conteudo = descriptografarBackup(conteudoBruto, chave);
  }

  const url = resolverUrlBanco(opcoes.databaseUrl);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const tabelasRes = await client.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );

    if (tabelasRes.rowCount && tabelasRes.rowCount > 0) {
      if (!opcoes.forcar) {
        throw new Error(
          `Banco destino não está vazio (${tabelasRes.rowCount} tabela(s)). Passe --forcar para sobrescrever.`,
        );
      }
      await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    }
  } finally {
    await client.end();
  }

  executarFerramentaPg(
    "pg_restore",
    url,
    ["--no-owner", "--no-privileges", "--exit-on-error"],
    conteudo,
  );
}

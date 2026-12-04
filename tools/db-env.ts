import { existsSync } from "node:fs";
import { resolve } from "node:path";

export function carregarEnvLocal(): void {
  const caminhoEnv = resolve(process.cwd(), ".env");
  if (existsSync(caminhoEnv) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(caminhoEnv);
  }
}

export function exigirEnv(nome: string): string {
  const valor = process.env[nome]?.trim();
  if (!valor) {
    throw new Error(`Variável de ambiente obrigatória ausente: ${nome}`);
  }
  return valor;
}

const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function ehHostLocal(urlString: string): boolean {
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    return HOSTS_LOCAIS.has(host);
  } catch {
    return false;
  }
}

export function mascararUrlBanco(urlString: string): string {
  try {
    const url = new URL(urlString);
    const porta = url.port || "5432";
    const banco = url.pathname.replace(/^\/+/, "") || "(sem-banco)";
    return `${url.hostname}:${porta}/${banco}`;
  } catch {
    return "(url-invalida)";
  }
}

export function exigirBancoLocalOuConfirmado(
  urlString: string,
  opcoes?: { argv?: readonly string[]; env?: NodeJS.ProcessEnv },
): void {
  if (ehHostLocal(urlString)) {
    return;
  }
  const argv = opcoes?.argv ?? process.argv;
  const env = opcoes?.env ?? process.env;
  const confirmadoPorFlag = argv.includes("--producao");
  const confirmadoPorEnv = env.PERMITIR_BANCO_REMOTO?.trim().toLowerCase() === "true";
  if (confirmadoPorFlag || confirmadoPorEnv) {
    return;
  }
  throw new Error(
    `Operação bloqueada: banco remoto detectado (${mascararUrlBanco(urlString)}). Passe --producao ou defina PERMITIR_BANCO_REMOTO=true para confirmar.`,
  );
}

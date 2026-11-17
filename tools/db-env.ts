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

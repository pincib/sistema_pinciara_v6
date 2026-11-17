import { randomBytes } from "node:crypto";
import argon2 from "argon2";

export const PARAMETROS_ARGON2ID = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

let hashFalsoCache: string | null = null;

export async function hashSenha(senha: string): Promise<string> {
  return argon2.hash(senha, PARAMETROS_ARGON2ID);
}

export async function verificarSenha(hash: string, senha: string): Promise<boolean> {
  if (!hash || !senha) {
    return false;
  }
  try {
    return await argon2.verify(hash, senha);
  } catch {
    return false;
  }
}

/**
 * Executa verificação contra um hash falso quando o e-mail não existe para manter tempo próximo.
 */
export async function verificarSenhaComTempoConstante(
  hashOuNull: string | null,
  senha: string,
): Promise<boolean> {
  if (!hashOuNull) {
    if (!hashFalsoCache) {
      hashFalsoCache = await hashSenha("hash-falso-para-equilibrio-de-tempo-pinciara");
    }
    await verificarSenha(hashFalsoCache, senha);
    return false;
  }
  return verificarSenha(hashOuNull, senha);
}

export function gerarSenhaTemporaria(): string {
  return randomBytes(12).toString("base64url");
}

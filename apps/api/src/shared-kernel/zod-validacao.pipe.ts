import { Injectable, type PipeTransform } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import type { z } from "zod";

export function mapearIssuesZod(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  chaveRaiz = "_raiz",
): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const issue of issues) {
    const chave = issue.path.length > 0 ? issue.path.map(String).join(".") : chaveRaiz;
    if (!(chave in campos)) {
      campos[chave] = issue.message;
    }
  }
  return campos;
}

const CAMPOS_SENHA = new Set(["senha", "senhaAtual", "senhaNova"]);

function sanitizarValorEntrada(valor: unknown, chave?: string): unknown {
  if (chave && CAMPOS_SENHA.has(chave)) {
    return valor;
  }
  if (typeof valor === "string") {
    return valor
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<\/?[a-z][^>]*>/gi, "");
  }
  if (Array.isArray(valor)) {
    return valor.map((item) => sanitizarValorEntrada(item));
  }
  if (valor !== null && typeof valor === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor)) {
      out[k] = sanitizarValorEntrada(v, k);
    }
    return out;
  }
  return valor;
}

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(valor: unknown): T {
    const resultado = this.schema.safeParse(valor);
    if (resultado.success) {
      return sanitizarValorEntrada(resultado.data) as T;
    }

    throw new DominioErro("VALIDACAO", "Dados inválidos", {
      campos: mapearIssuesZod(resultado.error.issues),
    });
  }
}

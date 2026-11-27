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

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  private readonly camposBrutos: ReadonlySet<string>;

  constructor(
    private readonly schema: z.ZodType<T>,
    opcoes?: { camposBrutos?: readonly string[] },
  ) {
    this.camposBrutos = new Set([...CAMPOS_SENHA, ...(opcoes?.camposBrutos ?? [])]);
  }

  private sanitizar(valor: unknown, chave?: string): unknown {
    if (chave && this.camposBrutos.has(chave)) {
      return valor;
    }
    if (typeof valor === "string") {
      return valor
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<\/?[a-z][^>]*>/gi, "");
    }
    if (Array.isArray(valor)) {
      return valor.map((item) => this.sanitizar(item));
    }
    if (valor !== null && typeof valor === "object") {
      const proto = Object.getPrototypeOf(valor);
      if (proto !== Object.prototype && proto !== null) {
        return valor;
      }
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(valor)) {
        out[k] = this.sanitizar(v, k);
      }
      return out;
    }
    return valor;
  }

  transform(valor: unknown): T {
    const sanitizado = this.sanitizar(valor);
    const resultado = this.schema.safeParse(sanitizado);
    if (resultado.success) {
      return resultado.data;
    }

    throw new DominioErro("VALIDACAO", "Dados inválidos", {
      campos: mapearIssuesZod(resultado.error.issues),
    });
  }
}

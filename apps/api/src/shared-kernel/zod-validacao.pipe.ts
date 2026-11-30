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
const MAX_PROFUNDIDADE_JSON = 24;

/**
 * Remove blocos `<script>...</script>` e tags HTML em tempo estritamente linear O(n),
 * sem backtracking de regex (evita ReDoS em payloads grandes ou maliciosos).
 */
export function removerTagsHtmlLinear(valor: string): string {
  if (!valor.includes("<")) {
    return valor;
  }

  let semScripts = valor;
  const lower = valor.toLowerCase();
  if (lower.includes("<script") && lower.includes("</script>")) {
    const partes: string[] = [];
    let cursor = 0;
    while (cursor < valor.length) {
      const inicio = lower.indexOf("<script", cursor);
      if (inicio === -1) {
        partes.push(valor.slice(cursor));
        break;
      }
      const proxChar = lower[inicio + 7];
      const delimitadorValido =
        proxChar === ">" ||
        proxChar === " " ||
        proxChar === "\t" ||
        proxChar === "\n" ||
        proxChar === "\r" ||
        proxChar === "/";
      if (!delimitadorValido) {
        partes.push(valor.slice(cursor, inicio + 7));
        cursor = inicio + 7;
        continue;
      }
      const fimAbertura = lower.indexOf(">", inicio + 7);
      if (fimAbertura === -1) {
        partes.push(valor.slice(cursor));
        break;
      }
      const fimFechamento = lower.indexOf("</script>", fimAbertura + 1);
      if (fimFechamento === -1) {
        partes.push(valor.slice(cursor));
        break;
      }
      partes.push(valor.slice(cursor, inicio));
      cursor = fimFechamento + "</script>".length;
    }
    semScripts = partes.join("");
  }

  // `[^<>]*` impede backtracking entre múltiplos `<` sem `>` -> O(n) garantido.
  return semScripts.replace(/<\/?[a-z][^<>]*>/gi, "");
}

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  private readonly camposBrutos: ReadonlySet<string>;

  constructor(
    private readonly schema: z.ZodType<T>,
    opcoes?: { camposBrutos?: readonly string[] },
  ) {
    this.camposBrutos = new Set([...CAMPOS_SENHA, ...(opcoes?.camposBrutos ?? [])]);
  }

  private sanitizar(valor: unknown, chave?: string, profundidade = 0): unknown {
    if (profundidade > MAX_PROFUNDIDADE_JSON) {
      throw new DominioErro("VALIDACAO", "Estrutura JSON excede a profundidade máxima permitida");
    }
    if (chave && this.camposBrutos.has(chave)) {
      return valor;
    }
    if (typeof valor === "string") {
      return removerTagsHtmlLinear(valor);
    }
    if (Array.isArray(valor)) {
      return valor.map((item) => this.sanitizar(item, undefined, profundidade + 1));
    }
    if (valor !== null && typeof valor === "object") {
      const proto = Object.getPrototypeOf(valor);
      if (proto !== Object.prototype && proto !== null) {
        return valor;
      }
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(valor)) {
        out[k] = this.sanitizar(v, k, profundidade + 1);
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

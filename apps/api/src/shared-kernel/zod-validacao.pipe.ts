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

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(valor: unknown): T {
    const resultado = this.schema.safeParse(valor);
    if (resultado.success) {
      return resultado.data;
    }

    throw new DominioErro("VALIDACAO", "Dados inválidos", {
      campos: mapearIssuesZod(resultado.error.issues),
    });
  }
}

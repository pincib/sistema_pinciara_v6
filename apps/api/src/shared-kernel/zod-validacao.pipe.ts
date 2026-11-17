import { Injectable, type PipeTransform } from "@nestjs/common";
import { DominioErro } from "@pinciara/shared";
import type { z } from "zod";

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(valor: unknown): T {
    const resultado = this.schema.safeParse(valor);
    if (resultado.success) {
      return resultado.data;
    }

    const campos: Record<string, string> = {};
    for (const issue of resultado.error.issues) {
      const chave = issue.path.length > 0 ? issue.path.map(String).join(".") : "_raiz";
      if (!(chave in campos)) {
        campos[chave] = issue.message;
      }
    }

    throw new DominioErro("VALIDACAO", "Dados inválidos", { campos });
  }
}

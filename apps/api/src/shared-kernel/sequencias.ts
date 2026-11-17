import { sql, type Transaction } from "kysely";
import type { BancoDados } from "../../db/types.js";

/**
 * Gera código sequencial imutável no formato `<PREFIXO><00001>` de forma atômica por prefixo.
 */
export async function gerarProximoCodigo(
  tx: Transaction<BancoDados>,
  prefixo: string,
): Promise<string> {
  if (!/^[A-Z]{2,4}$/.test(prefixo)) {
    throw new Error(`Prefixo de código inválido: ${prefixo}`);
  }

  const res = await sql<{ numero: number }>`
    INSERT INTO public.sequencias (prefixo, proximo)
    VALUES (${prefixo}, 2)
    ON CONFLICT (prefixo)
    DO UPDATE SET proximo = public.sequencias.proximo + 1
    RETURNING (proximo - 1) AS numero
  `.execute(tx);

  const numero = res.rows[0]?.numero ?? 1;
  return `${prefixo}${String(numero).padStart(5, "0")}`;
}

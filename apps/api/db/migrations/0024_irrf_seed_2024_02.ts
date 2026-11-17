import { type Kysely, sql } from "kysely";
import { FAIXAS_IRRF_2024_02 } from "../seeds/irrf.ts";

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const item of FAIXAS_IRRF_2024_02) {
    await sql`
      INSERT INTO public.irrf_faixas (
        vigencia_inicio,
        faixa,
        limite_inferior_centavos,
        limite_superior_centavos,
        aliquota_pb,
        deducao_centavos
      )
      VALUES (
        ${item.vigencia_inicio},
        ${item.faixa},
        ${item.limite_inferior_centavos},
        ${item.limite_superior_centavos},
        ${item.aliquota_pb},
        ${item.deducao_centavos}
      )
      ON CONFLICT (vigencia_inicio, faixa) DO NOTHING
    `.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DELETE FROM public.irrf_faixas WHERE vigencia_inicio = '2024-02-01'`.execute(db);
}

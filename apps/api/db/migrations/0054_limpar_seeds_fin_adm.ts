import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`DELETE FROM public.irrf_faixas WHERE vigencia_inicio = '2024-02-01'`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    INSERT INTO public.irrf_faixas (
      vigencia_inicio, faixa, limite_inferior_centavos, limite_superior_centavos, aliquota_pb, deducao_centavos
    ) VALUES
      ('2024-02-01', 1, 0, 225920, 0, 0),
      ('2024-02-01', 2, 225921, 282665, 750, 16944),
      ('2024-02-01', 3, 282666, 375105, 1500, 38144),
      ('2024-02-01', 4, 375106, 466468, 2250, 66277),
      ('2024-02-01', 5, 466469, NULL, 2750, 89600)
    ON CONFLICT (vigencia_inicio, faixa) DO NOTHING
  `.execute(db);
}

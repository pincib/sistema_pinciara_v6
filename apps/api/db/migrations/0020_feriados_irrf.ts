import { type Kysely, sql } from "kysely";
import { gerarCargaInicialFeriados } from "../seeds/feriados.ts";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.feriados (
      data date PRIMARY KEY,
      descricao text NOT NULL CHECK (length(trim(descricao)) > 0),
      tipo text NOT NULL CHECK (tipo IN ('nacional', 'estadual', 'municipal'))
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.irrf_faixas (
      vigencia_inicio date NOT NULL,
      faixa integer NOT NULL CHECK (faixa >= 1),
      limite_inferior_centavos bigint NOT NULL CHECK (limite_inferior_centavos >= 0),
      limite_superior_centavos bigint CHECK (
        limite_superior_centavos IS NULL OR limite_superior_centavos >= limite_inferior_centavos
      ),
      aliquota_pb integer NOT NULL CHECK (aliquota_pb >= 0 AND aliquota_pb <= 10000),
      deducao_centavos bigint NOT NULL CHECK (deducao_centavos >= 0),
      PRIMARY KEY (vigencia_inicio, faixa)
    )
  `.execute(db);

  const sementes = gerarCargaInicialFeriados();
  for (const f of sementes) {
    await sql`
      INSERT INTO public.feriados (data, descricao, tipo)
      VALUES (${f.data}, ${f.descricao}, ${f.tipo})
      ON CONFLICT (data) DO NOTHING
    `.execute(db);
  }
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.irrf_faixas`.execute(db);
  await sql`DROP TABLE IF EXISTS public.feriados`.execute(db);
}

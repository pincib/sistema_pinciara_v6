import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.indices_economicos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      indice text NOT NULL CHECK (indice IN ('IGP-M', 'IPCA', 'IVAR', 'INPC')),
      competencia text NOT NULL CHECK (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      variacao_pb integer NOT NULL CHECK (variacao_pb >= -10000 AND variacao_pb <= 100000),
      acumulado_12m_pb integer CHECK (
        acumulado_12m_pb IS NULL OR (acumulado_12m_pb >= -10000 AND acumulado_12m_pb <= 200000)
      ),
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (indice, competencia)
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.reajustes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE RESTRICT,
      indice text NOT NULL CHECK (indice IN ('IGP-M', 'IPCA', 'IVAR', 'INPC')),
      competencia text NOT NULL CHECK (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      data_aniversario date NOT NULL,
      aluguel_anterior_centavos bigint NOT NULL CHECK (aluguel_anterior_centavos > 0),
      variacao_indice_pb integer NOT NULL,
      variacao_aplicada_pb integer NOT NULL,
      aluguel_reajustado_centavos bigint NOT NULL CHECK (aluguel_reajustado_centavos > 0),
      deflacao_bloqueada boolean NOT NULL DEFAULT false,
      permitir_deflacao boolean NOT NULL DEFAULT false,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (contrato_id, competencia)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_reajustes_contrato
    ON public.reajustes (contrato_id, competencia DESC)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.reajustes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.indices_economicos`.execute(db);
}

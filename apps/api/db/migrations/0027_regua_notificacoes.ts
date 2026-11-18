import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.regua_notificacoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      cobranca_id integer NOT NULL REFERENCES public.cobrancas(id) ON DELETE RESTRICT,
      etapa text NOT NULL CHECK (etapa IN ('D-5', 'D0', 'D+3', 'D+10')),
      status text NOT NULL DEFAULT 'simulado' CHECK (status = 'simulado'),
      enviado_realmente boolean NOT NULL DEFAULT false CHECK (enviado_realmente = false),
      texto text NOT NULL CHECK (length(trim(texto)) > 0),
      gerado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (cobranca_id, etapa)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_regua_notificacoes_etapa
    ON public.regua_notificacoes (etapa, gerado_em DESC)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.regua_notificacoes`.execute(db);
}

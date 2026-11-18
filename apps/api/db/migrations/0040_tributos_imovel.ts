import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.tributos_imovel (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      tipo text NOT NULL CHECK (tipo IN ('iptu', 'taxa_lixo', 'funesbom', 'condominio')),
      exercicio integer NOT NULL CHECK (exercicio BETWEEN 2000 AND 2100),
      numero_cota integer NOT NULL CHECK (numero_cota >= 1),
      competencia text NOT NULL CHECK (competencia ~ '^\\d{4}-(0[1-9]|1[0-2])$'),
      valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
      vencimento text NOT NULL CHECK (vencimento ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      pago_em text CHECK (pago_em IS NULL OR pago_em ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      comprovante_anexo_id integer REFERENCES public.anexos(id) ON DELETE SET NULL,
      observacoes text,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_tributo_imovel_tipo_exercicio_cota UNIQUE (
        imovel_id,
        tipo,
        exercicio,
        numero_cota
      )
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_tributos_competencia ON public.tributos_imovel (competencia, imovel_id)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.idx_tributos_competencia`.execute(db);
  await sql`DROP TABLE IF EXISTS public.tributos_imovel`.execute(db);
}

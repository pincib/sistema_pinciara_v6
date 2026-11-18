import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.conciliacao_itens (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      arquivo_id integer NOT NULL REFERENCES public.arquivos_bancarios(id) ON DELETE RESTRICT,
      linha_numero integer NOT NULL CHECK (linha_numero >= 1),
      tipo_ocorrencia text NOT NULL,
      nosso_numero text,
      seu_numero text,
      documento_ref text,
      data_ocorrencia date,
      data_credito date,
      valor_centavos bigint NOT NULL CHECK (valor_centavos >= 0),
      status text NOT NULL CHECK (
        status IN ('liquidado', 'duplicado', 'nao_localizado', 'divergente', 'ignorado', 'resolvido')
      ),
      cobranca_id integer REFERENCES public.cobrancas(id) ON DELETE RESTRICT,
      baixa_id integer REFERENCES public.baixas(id) ON DELETE RESTRICT,
      motivo_classificacao text,
      justificativa_resolucao text,
      resolvido_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      resolvido_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_conciliacao_itens_arquivo_status
    ON public.conciliacao_itens (arquivo_id, status)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.conciliacao_itens`.execute(db);
}

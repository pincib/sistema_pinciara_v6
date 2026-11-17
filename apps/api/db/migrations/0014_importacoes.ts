import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.lotes_importacao (
      uuid uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      entidade text NOT NULL CHECK (entidade IN ('pessoa', 'imovel', 'lead')),
      nome_arquivo text NOT NULL CHECK (length(trim(nome_arquivo)) > 0),
      sha256 char(64) NOT NULL,
      status text NOT NULL DEFAULT 'mapear' CHECK (
        status IN ('mapear', 'validado_com_erros', 'validado', 'gravado', 'desfeito')
      ),
      separador char(1) NOT NULL DEFAULT ';' CHECK (separador IN (';', ',')),
      colunas jsonb NOT NULL DEFAULT '[]'::jsonb,
      linhas jsonb NOT NULL DEFAULT '[]'::jsonb,
      mapeamento jsonb NOT NULL DEFAULT '{}'::jsonb,
      erros_validacao jsonb NOT NULL DEFAULT '[]'::jsonb,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      desfeito_em timestamptz
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_lotes_importacao_sha256_ativo
    ON public.lotes_importacao (entidade, sha256)
    WHERE status <> 'desfeito'
  `.execute(db);

  await sql`
    CREATE TABLE public.lotes_importacao_itens (
      lote_uuid uuid NOT NULL REFERENCES public.lotes_importacao(uuid) ON DELETE CASCADE,
      entidade text NOT NULL CHECK (entidade IN ('pessoa', 'imovel', 'lead')),
      entidade_id integer NOT NULL CHECK (entidade_id > 0),
      versao_gravada integer NOT NULL DEFAULT 1,
      PRIMARY KEY (lote_uuid, entidade, entidade_id)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_lotes_importacao_itens_entidade
    ON public.lotes_importacao_itens (entidade, entidade_id)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.lotes_importacao_itens`.execute(db);
  await sql`DROP TABLE IF EXISTS public.lotes_importacao`.execute(db);
}

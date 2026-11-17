import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.campos_personalizados (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      tipo_registro text NOT NULL CHECK (
        tipo_registro IN ('imovel', 'pessoa', 'lead', 'contrato', 'tabela_livre')
      ),
      chave text NOT NULL CHECK (chave ~ '^[a-z][a-z0-9_]{1,59}$'),
      rotulo text NOT NULL CHECK (length(trim(rotulo)) >= 2),
      tipo_campo text NOT NULL CHECK (
        tipo_campo IN (
          'texto',
          'numero_inteiro',
          'dinheiro',
          'percentual',
          'data',
          'selecao',
          'booleano',
          'arquivo'
        )
      ),
      opcoes jsonb,
      obrigatorio boolean NOT NULL DEFAULT false,
      ativo boolean NOT NULL DEFAULT true,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_campos_personalizados_tipo_chave UNIQUE (tipo_registro, chave),
      CONSTRAINT chk_campos_personalizados_selecao_opcoes CHECK (
        tipo_campo <> 'selecao'
        OR (jsonb_typeof(opcoes) = 'array' AND jsonb_array_length(opcoes) > 0)
      )
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_campos_personalizados_tipo_ativo
    ON public.campos_personalizados (tipo_registro, ativo)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.campos_personalizados`.execute(db);
}

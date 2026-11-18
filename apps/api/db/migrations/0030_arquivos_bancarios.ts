import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.arquivos_bancarios (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nome_arquivo text NOT NULL CHECK (length(trim(nome_arquivo)) > 0),
      formato text NOT NULL CHECK (formato IN ('cnab240', 'cnab400', 'ofx')),
      hash_sha256 char(64) NOT NULL UNIQUE,
      banco_codigo text,
      total_linhas integer NOT NULL DEFAULT 0,
      candidatas_baixa integer NOT NULL DEFAULT 0,
      ignoradas integer NOT NULL DEFAULT 0,
      enviado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_arquivos_bancarios_criado
    ON public.arquivos_bancarios (criado_em DESC)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.arquivos_bancarios`.execute(db);
}

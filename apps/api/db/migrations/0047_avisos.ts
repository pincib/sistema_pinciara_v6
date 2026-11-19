import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.avisos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
      tipo text NOT NULL CHECK (
        tipo IN ('vencimento', 'atribuicao', 'lembrete', 'ciclo_bimestral', 'pendencia')
      ),
      mensagem text NOT NULL CHECK (length(trim(mensagem)) >= 1),
      link text,
      lido_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      origem_chave text NOT NULL,
      UNIQUE (usuario_id, origem_chave)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_avisos_usuario_lido
    ON public.avisos (usuario_id, lido_em, criado_em DESC)
  `.execute(db);

  await sql`
    CREATE TABLE public.preferencias_avisos (
      usuario_id integer PRIMARY KEY REFERENCES public.usuarios(id) ON DELETE CASCADE,
      sino boolean NOT NULL DEFAULT true,
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.preferencias_avisos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.avisos`.execute(db);
}

import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.sessoes (
      id bytea PRIMARY KEY,
      usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
      csrf text NOT NULL CHECK (length(trim(csrf)) > 0),
      criada_em timestamptz NOT NULL DEFAULT now(),
      expira_em timestamptz NOT NULL,
      ultimo_uso_em timestamptz NOT NULL DEFAULT now(),
      ip text,
      user_agent text,
      revogada_em timestamptz
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_sessoes_usuario_ativas
    ON public.sessoes (usuario_id)
    WHERE revogada_em IS NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.sessoes`.execute(db);
}

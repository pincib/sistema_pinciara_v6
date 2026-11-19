import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.ajuda_marcas (
      usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
      bloco text NOT NULL CHECK (length(trim(bloco)) >= 1),
      visto_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (usuario_id, bloco)
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.ajuda_marcas`.execute(db);
}

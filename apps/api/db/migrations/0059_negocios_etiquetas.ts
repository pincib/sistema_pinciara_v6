import { type Kysely, sql } from "kysely";

// Etiqueta visual (estilo Trello) por proprietário: sobrevive entre ciclos bimestrais.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.negocios_etiquetas (
      proprietario_pessoa_id integer PRIMARY KEY REFERENCES public.pessoas(id) ON DELETE CASCADE,
      cor text NOT NULL CHECK (cor IN ('verde', 'amarelo', 'laranja', 'vermelho', 'roxo', 'azul')),
      texto text NOT NULL DEFAULT '' CHECK (char_length(texto) <= 20),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.negocios_etiquetas`.execute(db);
}

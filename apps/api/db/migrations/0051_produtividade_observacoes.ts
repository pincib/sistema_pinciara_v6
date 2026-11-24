import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.produtividade_observacoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      card_id integer REFERENCES public.kanban_cards(id) ON DELETE CASCADE,
      evento_id integer REFERENCES public.agenda_eventos(id) ON DELETE CASCADE,
      autor_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      texto text NOT NULL CHECK (length(trim(texto)) BETWEEN 1 AND 2000),
      criado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz,
      CONSTRAINT chk_produtividade_observacoes_alvo
        CHECK ((card_id IS NOT NULL) <> (evento_id IS NOT NULL))
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_produtividade_observacoes_card
    ON public.produtividade_observacoes (card_id, criado_em DESC)
    WHERE card_id IS NOT NULL AND deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_produtividade_observacoes_evento
    ON public.produtividade_observacoes (evento_id, criado_em DESC)
    WHERE evento_id IS NOT NULL AND deletado_em IS NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.idx_produtividade_observacoes_evento`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_produtividade_observacoes_card`.execute(db);
  await sql`DROP TABLE IF EXISTS public.produtividade_observacoes`.execute(db);
}

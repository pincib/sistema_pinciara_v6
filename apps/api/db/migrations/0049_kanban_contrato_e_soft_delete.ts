import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.kanban_cards
    ADD COLUMN contrato_id integer REFERENCES public.contratos(id) ON DELETE SET NULL
  `.execute(db);

  await sql`
    ALTER TABLE public.kanban_quadros
    ADD COLUMN deletado_em timestamptz
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.kanban_quadros
    DROP COLUMN IF EXISTS deletado_em
  `.execute(db);

  await sql`
    ALTER TABLE public.kanban_cards
    DROP COLUMN IF EXISTS contrato_id
  `.execute(db);
}

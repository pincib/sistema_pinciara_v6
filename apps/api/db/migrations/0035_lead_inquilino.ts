import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.leads
    ADD COLUMN IF NOT EXISTS inquilino_pessoa_id integer REFERENCES public.pessoas(id) ON DELETE SET NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.leads DROP COLUMN IF EXISTS inquilino_pessoa_id`.execute(db);
}

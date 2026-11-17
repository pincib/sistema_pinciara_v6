import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.modulos_ativos (
      nome text PRIMARY KEY CHECK (length(trim(nome)) > 0),
      ativo boolean NOT NULL DEFAULT true,
      ativado_em timestamptz,
      desativado_em timestamptz
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.modulos_ativos`.execute(db);
}

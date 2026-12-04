import { type Kysely, sql } from "kysely";

// Campos do cadastro por finalidade (metragens, padrão, documentação...) como chave → texto.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.imovel_detalhes ADD COLUMN caracteristicas jsonb NOT NULL DEFAULT '{}'::jsonb`.execute(
    db,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.imovel_detalhes DROP COLUMN IF EXISTS caracteristicas`.execute(db);
}

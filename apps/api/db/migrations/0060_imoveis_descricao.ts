import { type Kysely, sql } from "kysely";

// Descrição livre do imóvel (como ele é), visível na ficha sem dados confidenciais.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.imoveis ADD COLUMN descricao text`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE public.imoveis DROP COLUMN IF EXISTS descricao`.execute(db);
}

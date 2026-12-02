import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.negocios_cartoes
      DROP CONSTRAINT IF EXISTS negocios_cartoes_coluna_check
  `.execute(db);

  await sql`
    ALTER TABLE public.negocios_cartoes
      ADD CONSTRAINT negocios_cartoes_coluna_check
      CHECK (coluna IN ('atualizar', 'contatado', 'atualizado', 'retirado', 'invalido'))
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    UPDATE public.negocios_cartoes
    SET coluna = 'atualizar'
    WHERE coluna = 'invalido'
  `.execute(db);

  await sql`
    ALTER TABLE public.negocios_cartoes
      DROP CONSTRAINT IF EXISTS negocios_cartoes_coluna_check
  `.execute(db);

  await sql`
    ALTER TABLE public.negocios_cartoes
      ADD CONSTRAINT negocios_cartoes_coluna_check
      CHECK (coluna IN ('atualizar', 'contatado', 'atualizado', 'retirado'))
  `.execute(db);
}

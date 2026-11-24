import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.notas
      ADD COLUMN lead_id integer REFERENCES public.leads(id) ON DELETE SET NULL,
      ADD COLUMN pessoa_id integer REFERENCES public.pessoas(id) ON DELETE SET NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_notas_imovel
    ON public.notas (imovel_id)
    WHERE imovel_id IS NOT NULL AND deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_notas_lead
    ON public.notas (lead_id)
    WHERE lead_id IS NOT NULL AND deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_notas_pessoa
    ON public.notas (pessoa_id)
    WHERE pessoa_id IS NOT NULL AND deletado_em IS NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.idx_notas_pessoa`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_notas_lead`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_notas_imovel`.execute(db);
  await sql`
    ALTER TABLE public.notas
      DROP COLUMN IF EXISTS pessoa_id,
      DROP COLUMN IF EXISTS lead_id
  `.execute(db);
}

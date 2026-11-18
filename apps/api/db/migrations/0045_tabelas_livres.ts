import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.tabelas_livres (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nome text NOT NULL CHECK (length(trim(nome)) >= 1),
      esquema jsonb NOT NULL DEFAULT '[]'::jsonb,
      imovel_id integer REFERENCES public.imoveis(id) ON DELETE SET NULL,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      deletado_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.tabela_livre_linhas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      tabela_id integer NOT NULL REFERENCES public.tabelas_livres(id) ON DELETE CASCADE,
      dados jsonb NOT NULL DEFAULT '{}'::jsonb,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_tabela_livre_linhas_tabela
    ON public.tabela_livre_linhas (tabela_id, id)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_tabela_livre_linhas_versao
    BEFORE UPDATE ON public.tabela_livre_linhas
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_tabela_livre_linhas_versao ON public.tabela_livre_linhas`.execute(
    db,
  );
  await sql`DROP INDEX IF EXISTS public.idx_tabela_livre_linhas_tabela`.execute(db);
  await sql`DROP TABLE IF EXISTS public.tabela_livre_linhas`.execute(db);
  await sql`DROP TABLE IF EXISTS public.tabelas_livres`.execute(db);
}

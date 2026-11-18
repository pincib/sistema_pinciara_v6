import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.notas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      parent_id integer REFERENCES public.notas(id) ON DELETE RESTRICT,
      titulo text NOT NULL CHECK (length(trim(titulo)) >= 1),
      conteudo jsonb NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
      favorita boolean NOT NULL DEFAULT false,
      estado text NOT NULL DEFAULT 'ativa' CHECK (estado IN ('ativa', 'arquivada', 'lixeira')),
      arquivado_em timestamptz,
      imovel_id integer REFERENCES public.imoveis(id) ON DELETE SET NULL,
      versao integer NOT NULL DEFAULT 1,
      posicao bigint NOT NULL DEFAULT 1000000000,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      deletado_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_notas_parent ON public.notas (parent_id, posicao, id)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_notas_versao
    BEFORE UPDATE ON public.notas
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.nota_versoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nota_id integer NOT NULL CHECK (nota_id > 0),
      versao integer NOT NULL CHECK (versao >= 1),
      titulo text NOT NULL CHECK (length(trim(titulo)) >= 1),
      conteudo jsonb NOT NULL,
      criado_por integer,
      criado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT uq_nota_versao UNIQUE (nota_id, versao)
    )
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_nota_versao_insert()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.notas WHERE id = NEW.nota_id) THEN
        RAISE EXCEPTION 'NAO_ENCONTRADO: Nota #% não encontrada para snapshot', NEW.nota_id
          USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_nota_versoes_fk_insert
    BEFORE INSERT ON public.nota_versoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_nota_versao_insert()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_nota_versoes_imutavel
    BEFORE UPDATE OR DELETE OR TRUNCATE ON public.nota_versoes
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_nota_versoes_imutavel ON public.nota_versoes`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_nota_versoes_fk_insert ON public.nota_versoes`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_nota_versao_insert()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.nota_versoes`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_notas_versao ON public.notas`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_notas_parent`.execute(db);
  await sql`DROP TABLE IF EXISTS public.notas`.execute(db);
}

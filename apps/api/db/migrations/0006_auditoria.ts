import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.auditoria (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      criado_em timestamptz NOT NULL DEFAULT now(),
      usuario_id integer,
      ip text,
      acao text NOT NULL CHECK (
        acao IN (
          'criar',
          'alterar',
          'apagar',
          'login',
          'logout',
          'falha_login',
          'estorno',
          'fechar_mes',
          'reabrir_mes',
          'exportar',
          'download_anexo'
        )
      ),
      entidade text NOT NULL CHECK (length(trim(entidade)) > 0),
      entidade_id text,
      antes jsonb,
      depois jsonb,
      hash_anterior char(64) NOT NULL,
      hash char(64) NOT NULL
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_auditoria_entidade
    ON public.auditoria (entidade, entidade_id)
  `.execute(db);

  await sql`
    CREATE INDEX idx_auditoria_usuario_criado
    ON public.auditoria (usuario_id, criado_em DESC)
  `.execute(db);

  await sql`
    CREATE INDEX idx_auditoria_criado_em
    ON public.auditoria (criado_em DESC)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_auditoria_nao_muda_row
    BEFORE UPDATE OR DELETE ON public.auditoria
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_auditoria_nao_muda_truncate
    BEFORE TRUNCATE ON public.auditoria
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.auditoria`.execute(db);
}

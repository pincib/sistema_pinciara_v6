import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE public.imoveis
      ADD COLUMN ativo boolean NOT NULL DEFAULT true,
      ADD COLUMN inativado_em timestamptz
  `.execute(db);

  await sql`
    CREATE TABLE public.negocios_ciclos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      inicio date NOT NULL,
      duracao_dias integer NOT NULL DEFAULT 60 CHECK (duracao_dias >= 1 AND duracao_dias <= 365),
      estado text NOT NULL CHECK (estado IN ('aberto', 'encerrado')),
      encerrado_em timestamptz,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_negocios_ciclos_aberto
    ON public.negocios_ciclos ((estado))
    WHERE estado = 'aberto'
  `.execute(db);

  await sql`
    CREATE TABLE public.negocios_cartoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      ciclo_id integer NOT NULL REFERENCES public.negocios_ciclos(id) ON DELETE RESTRICT,
      proprietario_pessoa_id integer NOT NULL REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      coluna text NOT NULL CHECK (coluna IN ('atualizar', 'contatado', 'atualizado', 'retirado')),
      ultimo_contato_em timestamptz,
      ultimo_atualizado_em timestamptz,
      versao integer NOT NULL DEFAULT 1,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (ciclo_id, proprietario_pessoa_id)
    )
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_negocios_cartoes_versao
    BEFORE UPDATE ON public.negocios_cartoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE INDEX idx_negocios_cartoes_ciclo_coluna
    ON public.negocios_cartoes (ciclo_id, coluna)
  `.execute(db);

  await sql`
    CREATE TABLE public.negocios_contatos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      cartao_id integer NOT NULL REFERENCES public.negocios_cartoes(id) ON DELETE CASCADE,
      canal text NOT NULL CHECK (canal IN ('whatsapp')),
      usuario_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE TABLE public.jobs_execucoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nome text NOT NULL,
      iniciado_em timestamptz NOT NULL DEFAULT now(),
      terminado_em timestamptz,
      resultado jsonb,
      erro text
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_jobs_execucoes_nome_inicio
    ON public.jobs_execucoes (nome, iniciado_em DESC)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.jobs_execucoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.negocios_contatos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.negocios_cartoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.negocios_ciclos`.execute(db);
  await sql`
    ALTER TABLE public.imoveis
      DROP COLUMN IF EXISTS inativado_em,
      DROP COLUMN IF EXISTS ativo
  `.execute(db);
}

import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.lead_interacoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id integer NOT NULL CHECK (lead_id > 0),
      canal text NOT NULL CHECK (canal IN ('telefone', 'whatsapp', 'email', 'presencial', 'portal')),
      direcao text NOT NULL CHECK (direcao IN ('recebida', 'realizada')),
      resultado text NOT NULL CHECK (length(trim(resultado)) > 0),
      realizada_em timestamptz NOT NULL DEFAULT now(),
      usuario_id integer,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_lead_interacoes_lead
    ON public.lead_interacoes (lead_id, realizada_em DESC)
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_lead_filho_append_only_insert()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.leads WHERE id = NEW.lead_id) THEN
        RAISE EXCEPTION 'NAO_ENCONTRADO: Lead #% não encontrado', NEW.lead_id
          USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_interacoes_fk_insert
    BEFORE INSERT ON public.lead_interacoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_lead_filho_append_only_insert()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_interacoes_imutavel_row
    BEFORE UPDATE OR DELETE ON public.lead_interacoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_interacoes_imutavel_truncate
    BEFORE TRUNCATE ON public.lead_interacoes
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TABLE public.lead_followups (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id integer NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
      tipo text NOT NULL CHECK (
        tipo IN ('ligacao', 'telefone', 'whatsapp', 'email', 'visita', 'retorno', 'outro')
      ),
      data_agendada date NOT NULL,
      observacao text,
      status text NOT NULL DEFAULT 'pendente' CHECK (
        status IN ('pendente', 'concluido', 'cancelado')
      ),
      usuario_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      concluido_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (lead_id, data_agendada, tipo)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_lead_followups_pendentes
    ON public.lead_followups (status, data_agendada)
    WHERE status = 'pendente'
  `.execute(db);

  await sql`
    CREATE TABLE public.lead_reatribuicoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id integer NOT NULL CHECK (lead_id > 0),
      de_corretor_id integer,
      para_corretor_id integer NOT NULL CHECK (para_corretor_id > 0),
      de_usuario_id integer,
      para_usuario_id integer,
      motivo text NOT NULL CHECK (length(trim(motivo)) >= 3),
      origem text NOT NULL CHECK (origem IN ('manual', 'sla')),
      autor_usuario_id integer,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_lead_reatribuicoes_lead
    ON public.lead_reatribuicoes (lead_id, criado_em DESC)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_reatribuicoes_fk_insert
    BEFORE INSERT ON public.lead_reatribuicoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_lead_filho_append_only_insert()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_reatribuicoes_imutavel_row
    BEFORE UPDATE OR DELETE ON public.lead_reatribuicoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_reatribuicoes_imutavel_truncate
    BEFORE TRUNCATE ON public.lead_reatribuicoes
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_reatribuicoes_imutavel_truncate ON public.lead_reatribuicoes
  `.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_reatribuicoes_imutavel_row ON public.lead_reatribuicoes
  `.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_reatribuicoes_fk_insert ON public.lead_reatribuicoes
  `.execute(db);
  await sql`DROP TABLE IF EXISTS public.lead_reatribuicoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.lead_followups`.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_interacoes_imutavel_truncate ON public.lead_interacoes
  `.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_interacoes_imutavel_row ON public.lead_interacoes
  `.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_interacoes_fk_insert ON public.lead_interacoes
  `.execute(db);
  await sql`DROP TABLE IF EXISTS public.lead_interacoes`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_lead_filho_append_only_insert()`.execute(db);
}

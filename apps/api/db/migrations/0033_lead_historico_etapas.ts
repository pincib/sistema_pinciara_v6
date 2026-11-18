import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.lead_historico_etapas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      lead_id integer NOT NULL CHECK (lead_id > 0),
      de_etapa text NOT NULL CHECK (
        de_etapa IN ('novo', 'contato', 'visita', 'proposta', 'negociacao', 'ganho', 'perdido')
      ),
      para_etapa text NOT NULL CHECK (
        para_etapa IN ('novo', 'contato', 'visita', 'proposta', 'negociacao', 'ganho', 'perdido')
      ),
      motivo text,
      usuario_id integer,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_lead_historico_etapas_lead
    ON public.lead_historico_etapas (lead_id, criado_em DESC)
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_lead_historico_insert()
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
    CREATE TRIGGER trg_lead_historico_etapas_fk_insert
    BEFORE INSERT ON public.lead_historico_etapas
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_lead_historico_insert()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_historico_etapas_imutavel_row
    BEFORE UPDATE OR DELETE ON public.lead_historico_etapas
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_lead_historico_etapas_imutavel_truncate
    BEFORE TRUNCATE ON public.lead_historico_etapas
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_historico_etapas_imutavel_truncate ON public.lead_historico_etapas
  `.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_historico_etapas_imutavel_row ON public.lead_historico_etapas
  `.execute(db);
  await sql`
    DROP TRIGGER IF EXISTS trg_lead_historico_etapas_fk_insert ON public.lead_historico_etapas
  `.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_lead_historico_insert()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.lead_historico_etapas`.execute(db);
}

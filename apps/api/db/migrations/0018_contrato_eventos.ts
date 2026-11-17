import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.contrato_eventos (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contrato_id integer NOT NULL CHECK (contrato_id > 0),
      tipo text NOT NULL CHECK (
        tipo IN ('criado', 'ativacao', 'garantia', 'aditivo', 'reajuste', 'renovacao', 'rescisao', 'status')
      ),
      data_evento date NOT NULL,
      payload jsonb NOT NULL DEFAULT '{}'::jsonb,
      criado_por integer,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_contrato_eventos_contrato
    ON public.contrato_eventos (contrato_id, data_evento DESC, id DESC)
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_contrato_evento_insert()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM public.contratos WHERE id = NEW.contrato_id) THEN
        RAISE EXCEPTION 'NAO_ENCONTRADO: Contrato #% não encontrado', NEW.contrato_id
          USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_contrato_eventos_fk_insert
    BEFORE INSERT ON public.contrato_eventos
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_contrato_evento_insert()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_contrato_eventos_imutavel_row
    BEFORE UPDATE OR DELETE ON public.contrato_eventos
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_contrato_eventos_imutavel_truncate
    BEFORE TRUNCATE ON public.contrato_eventos
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_contrato_eventos_imutavel_truncate ON public.contrato_eventos`.execute(
    db,
  );
  await sql`DROP TRIGGER IF EXISTS trg_contrato_eventos_imutavel_row ON public.contrato_eventos`.execute(
    db,
  );
  await sql`DROP TRIGGER IF EXISTS trg_contrato_eventos_fk_insert ON public.contrato_eventos`.execute(
    db,
  );
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_contrato_evento_insert()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.contrato_eventos`.execute(db);
}

import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.fechamentos_mes (
      competencia char(7) PRIMARY KEY CHECK (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'fechado', 'reaberto')),
      fechado_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      fechado_em timestamptz,
      reaberto_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      reaberto_em timestamptz,
      motivo_reabertura text,
      simulacao jsonb,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT chk_fechamento_motivo_reabertura CHECK (
        status <> 'reaberto' OR (motivo_reabertura IS NOT NULL AND length(trim(motivo_reabertura)) >= 5)
      )
    )
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_exigir_mes_aberto(p_competencia text)
    RETURNS void AS $$
    DECLARE
      v_status text;
    BEGIN
      IF p_competencia IS NULL THEN
        RETURN;
      END IF;
      SELECT status INTO v_status FROM public.fechamentos_mes WHERE competencia = p_competencia;
      IF v_status = 'fechado' THEN
        RAISE EXCEPTION 'MES_FECHADO: competência % está fechada e não aceita alterações', p_competencia;
      END IF;
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_trg_competencia_direta_mes_fechado()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP IN ('INSERT', 'UPDATE') THEN
        PERFORM public.fn_exigir_mes_aberto(NEW.competencia);
      END IF;
      IF TG_OP IN ('UPDATE', 'DELETE') THEN
        PERFORM public.fn_exigir_mes_aberto(OLD.competencia);
      END IF;
      RETURN COALESCE(NEW, OLD);
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_trg_item_cobranca_mes_fechado()
    RETURNS trigger AS $$
    DECLARE
      v_comp text;
    BEGIN
      IF TG_OP IN ('INSERT', 'UPDATE') THEN
        SELECT competencia INTO v_comp FROM public.cobrancas WHERE id = NEW.cobranca_id;
        PERFORM public.fn_exigir_mes_aberto(v_comp);
      END IF;
      IF TG_OP IN ('UPDATE', 'DELETE') THEN
        SELECT competencia INTO v_comp FROM public.cobrancas WHERE id = OLD.cobranca_id;
        PERFORM public.fn_exigir_mes_aberto(v_comp);
      END IF;
      RETURN COALESCE(NEW, OLD);
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_trg_anexo_despesa_mes_fechado()
    RETURNS trigger AS $$
    DECLARE
      v_comp text;
    BEGIN
      IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.entidade_tipo = 'despesa' THEN
        SELECT competencia INTO v_comp FROM public.despesas WHERE id = NEW.entidade_id;
        PERFORM public.fn_exigir_mes_aberto(v_comp);
      END IF;
      IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.entidade_tipo = 'despesa' THEN
        SELECT competencia INTO v_comp FROM public.despesas WHERE id = OLD.entidade_id;
        PERFORM public.fn_exigir_mes_aberto(v_comp);
      END IF;
      RETURN COALESCE(NEW, OLD);
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_cobrancas_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.cobrancas
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_competencia_direta_mes_fechado()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_despesas_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.despesas
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_competencia_direta_mes_fechado()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_razao_mes_fechado
    BEFORE INSERT ON public.razao
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_competencia_direta_mes_fechado()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_cobranca_itens_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.cobranca_itens
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_item_cobranca_mes_fechado()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_baixas_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.baixas
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_item_cobranca_mes_fechado()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_repasses_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.repasses
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_item_cobranca_mes_fechado()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_anexos_despesa_mes_fechado
    BEFORE INSERT OR UPDATE OR DELETE ON public.anexos
    FOR EACH ROW EXECUTE FUNCTION public.fn_trg_anexo_despesa_mes_fechado()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_anexos_despesa_mes_fechado ON public.anexos`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_repasses_mes_fechado ON public.repasses`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_baixas_mes_fechado ON public.baixas`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_cobranca_itens_mes_fechado ON public.cobranca_itens`.execute(
    db,
  );
  await sql`DROP TRIGGER IF EXISTS trg_razao_mes_fechado ON public.razao`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_despesas_mes_fechado ON public.despesas`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_cobrancas_mes_fechado ON public.cobrancas`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_trg_anexo_despesa_mes_fechado()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_trg_item_cobranca_mes_fechado()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_trg_competencia_direta_mes_fechado()`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_exigir_mes_aberto(text)`.execute(db);
  await sql`DROP TABLE IF EXISTS public.fechamentos_mes`.execute(db);
}

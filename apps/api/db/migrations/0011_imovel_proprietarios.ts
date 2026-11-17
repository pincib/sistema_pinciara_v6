import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.imovel_proprietarios (
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE CASCADE,
      pessoa_id integer NOT NULL REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      cota_pb integer NOT NULL CHECK (cota_pb > 0 AND cota_pb <= 10000),
      ativo boolean NOT NULL DEFAULT true,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (imovel_id, pessoa_id)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_imovel_proprietarios_pessoa
    ON public.imovel_proprietarios (pessoa_id)
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_cotas_imovel()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_imovel_id integer;
      v_existe integer;
      v_qtd integer;
      v_soma bigint;
    BEGIN
      IF TG_TABLE_NAME = 'imoveis' THEN
        IF TG_OP = 'DELETE' THEN
          RETURN NULL;
        END IF;
        v_imovel_id := NEW.id;
      ELSE
        v_imovel_id := COALESCE(NEW.imovel_id, OLD.imovel_id);
      END IF;

      SELECT 1 INTO v_existe FROM public.imoveis WHERE id = v_imovel_id;
      IF NOT FOUND THEN
        RETURN NULL;
      END IF;

      PERFORM pg_advisory_xact_lock(hashtext('imovel_proprietarios:' || v_imovel_id::text));

      SELECT count(*)::int, coalesce(sum(cota_pb), 0)::bigint
      INTO v_qtd, v_soma
      FROM public.imovel_proprietarios
      WHERE imovel_id = v_imovel_id AND ativo = true;

      IF v_qtd < 1 OR v_soma <> 10000 THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: COTAS_NAO_SOMAM_100 (imovel_id=%, ativos=%, soma=%)',
          v_imovel_id, v_qtd, v_soma
          USING ERRCODE = 'P0001';
      END IF;

      RETURN NULL;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE CONSTRAINT TRIGGER trg_imovel_cotas_imovel
    AFTER INSERT OR UPDATE ON public.imoveis
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_cotas_imovel()
  `.execute(db);

  await sql`
    CREATE CONSTRAINT TRIGGER trg_imovel_cotas_proprietarios
    AFTER INSERT OR UPDATE OR DELETE ON public.imovel_proprietarios
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_cotas_imovel()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_imovel_cotas_proprietarios ON public.imovel_proprietarios`.execute(
    db,
  );
  await sql`DROP TRIGGER IF EXISTS trg_imovel_cotas_imovel ON public.imoveis`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_cotas_imovel()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.imovel_proprietarios`.execute(db);
}

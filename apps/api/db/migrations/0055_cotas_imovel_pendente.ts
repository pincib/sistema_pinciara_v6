import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql
    .raw(`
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

      SELECT CASE WHEN pendente THEN 1 ELSE 0 END INTO v_existe FROM public.imoveis WHERE id = v_imovel_id;
      IF NOT FOUND THEN
        RETURN NULL;
      END IF;

      PERFORM pg_advisory_xact_lock(hashtext('imovel_proprietarios:' || v_imovel_id::text));

      SELECT count(*)::int, coalesce(sum(cota_pb), 0)::bigint
      INTO v_qtd, v_soma
      FROM public.imovel_proprietarios
      WHERE imovel_id = v_imovel_id AND ativo = true;

      -- imóvel pendente (ex.: importação) pode ficar sem proprietário até ser concluído
      IF v_qtd = 0 AND v_existe = 1 THEN
        RETURN NULL;
      END IF;

      IF v_qtd < 1 OR v_soma <> 10000 THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: COTAS_NAO_SOMAM_100 (imovel_id=%, ativos=%, soma=%)',
          v_imovel_id, v_qtd, v_soma
          USING ERRCODE = 'P0001';
      END IF;

      RETURN NULL;
    END;
    $$
  `)
    .execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql
    .raw(`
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
  `)
    .execute(db);
}

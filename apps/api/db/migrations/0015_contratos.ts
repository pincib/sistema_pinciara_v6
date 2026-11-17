import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.contratos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE CHECK (length(trim(codigo)) > 0),
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      fiador_id integer REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      status text NOT NULL DEFAULT 'pendente' CHECK (
        status IN ('pendente', 'ativo', 'em_renovacao', 'encerrado', 'rescindido')
      ),
      tipo_locacao text NOT NULL DEFAULT 'residencial' CHECK (
        tipo_locacao IN ('residencial', 'comercial', 'temporada', 'ambos')
      ),
      inicio date NOT NULL,
      fim date NOT NULL,
      data_base date NOT NULL,
      dia_vencimento integer NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
      aluguel_centavos bigint NOT NULL CHECK (aluguel_centavos > 0),
      taxa_adm_pb integer NOT NULL DEFAULT 1000 CHECK (taxa_adm_pb >= 0 AND taxa_adm_pb <= 10000),
      indice_reajuste text NOT NULL DEFAULT 'IGP-M' CHECK (
        indice_reajuste IN ('IGP-M', 'IPCA', 'IVAR', 'INPC')
      ),
      multa_rescisao_meses integer NOT NULL DEFAULT 3 CHECK (multa_rescisao_meses >= 0),
      multa_rescisao_centavos bigint CHECK (
        multa_rescisao_centavos IS NULL OR multa_rescisao_centavos >= 0
      ),
      observacoes text,
      campos jsonb NOT NULL DEFAULT '{}'::jsonb,
      ativado_em timestamptz,
      encerrado_em timestamptz,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz,
      CONSTRAINT chk_contratos_datas CHECK (fim >= inicio)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_contratos_imovel
    ON public.contratos (imovel_id)
    WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_contratos_status
    ON public.contratos (status)
    WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE INDEX idx_contratos_fiador
    ON public.contratos (fiador_id)
    WHERE fiador_id IS NOT NULL
  `.execute(db);

  await sql`
    CREATE TABLE public.contrato_inquilinos (
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE CASCADE,
      pessoa_id integer NOT NULL REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      cota_pb integer NOT NULL CHECK (cota_pb > 0 AND cota_pb <= 10000),
      ativo boolean NOT NULL DEFAULT true,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (contrato_id, pessoa_id)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_contrato_inquilinos_pessoa
    ON public.contrato_inquilinos (pessoa_id)
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_bloquear_alteracao_codigo_contrato()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.codigo IS DISTINCT FROM OLD.codigo THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: CODIGO_IMUTAVEL' USING ERRCODE = 'P0001';
      END IF;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_contratos_codigo_imutavel
    BEFORE UPDATE ON public.contratos
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_alteracao_codigo_contrato()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_contratos_versao
    BEFORE UPDATE ON public.contratos
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_validar_inquilinos_contrato()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      v_contrato_id integer;
      v_status text;
      v_deletado timestamptz;
      v_qtd integer;
      v_soma bigint;
    BEGIN
      IF TG_TABLE_NAME = 'contratos' THEN
        IF TG_OP = 'DELETE' THEN
          RETURN NULL;
        END IF;
        v_contrato_id := NEW.id;
      ELSE
        v_contrato_id := COALESCE(NEW.contrato_id, OLD.contrato_id);
      END IF;

      SELECT status, deletado_em INTO v_status, v_deletado
      FROM public.contratos
      WHERE id = v_contrato_id;

      IF NOT FOUND OR v_deletado IS NOT NULL THEN
        RETURN NULL;
      END IF;

      IF v_status NOT IN ('ativo', 'em_renovacao') THEN
        RETURN NULL;
      END IF;

      PERFORM pg_advisory_xact_lock(hashtext('contrato_inquilinos:' || v_contrato_id::text));

      SELECT count(*)::int, coalesce(sum(cota_pb), 0)::bigint
      INTO v_qtd, v_soma
      FROM public.contrato_inquilinos
      WHERE contrato_id = v_contrato_id AND ativo = true;

      IF v_qtd < 1 OR v_soma <> 10000 THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: CONTRATO_INQUILINOS_INVALIDOS (contrato_id=%, ativos=%, soma=%)',
          v_contrato_id, v_qtd, v_soma
          USING ERRCODE = 'P0001';
      END IF;

      RETURN NULL;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE CONSTRAINT TRIGGER trg_contrato_inquilinos_contrato
    AFTER INSERT OR UPDATE ON public.contratos
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_inquilinos_contrato()
  `.execute(db);

  await sql`
    CREATE CONSTRAINT TRIGGER trg_contrato_inquilinos_partes
    AFTER INSERT OR UPDATE OR DELETE ON public.contrato_inquilinos
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION public.fn_validar_inquilinos_contrato()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_contrato_inquilinos_partes ON public.contrato_inquilinos`.execute(
    db,
  );
  await sql`DROP TRIGGER IF EXISTS trg_contrato_inquilinos_contrato ON public.contratos`.execute(
    db,
  );
  await sql`DROP FUNCTION IF EXISTS public.fn_validar_inquilinos_contrato()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.contrato_inquilinos`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_contratos_versao ON public.contratos`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_contratos_codigo_imutavel ON public.contratos`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_bloquear_alteracao_codigo_contrato()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.contratos`.execute(db);
}

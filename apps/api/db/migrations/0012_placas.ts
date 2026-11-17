import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.placas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE,
      altura_cm integer NOT NULL CHECK (altura_cm > 0),
      comprimento_cm integer NOT NULL CHECK (comprimento_cm > 0),
      material text NOT NULL CHECK (material IN ('lona', 'adesivo')),
      pretensao text NOT NULL CHECK (pretensao IN ('compre', 'alugue', 'ambos')),
      estado text NOT NULL DEFAULT 'estoque' CHECK (
        estado IN ('estoque', 'a_fazer', 'utilizada', 'manutencao')
      ),
      imovel_id integer REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      data_instalacao date,
      data_expiracao date,
      data_remocao date,
      responsavel_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      foto_anexo_id integer,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      deletado_em timestamptz,
      CONSTRAINT chk_placas_estado_imovel CHECK ((estado = 'utilizada') = (imovel_id IS NOT NULL)),
      CONSTRAINT chk_placas_datas_expiracao CHECK (
        data_instalacao IS NULL OR data_expiracao IS NULL OR data_instalacao <= data_expiracao
      ),
      CONSTRAINT chk_placas_datas_remocao CHECK (
        data_instalacao IS NULL OR data_remocao IS NULL OR data_remocao >= data_instalacao
      )
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_placas_estado_material ON public.placas (estado, material, deletado_em)
  `.execute(db);

  await sql`
    CREATE INDEX idx_placas_imovel_id ON public.placas (imovel_id) WHERE imovel_id IS NOT NULL
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_bloquear_alteracao_codigo_placa()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF NEW.codigo IS DISTINCT FROM OLD.codigo THEN
        RAISE EXCEPTION 'REGRA_NEGOCIO: Código da placa é imutável';
      END IF;
      RETURN NEW;
    END;
    $$
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_placas_codigo_imutavel
    BEFORE UPDATE ON public.placas
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_alteracao_codigo_placa()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_placas_versao
    BEFORE UPDATE ON public.placas
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.placa_movimentos (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      placa_id integer NOT NULL CHECK (placa_id > 0),
      usuario_id integer,
      de_estado text,
      para_estado text NOT NULL CHECK (
        para_estado IN ('estoque', 'a_fazer', 'utilizada', 'manutencao')
      ),
      de_imovel_id integer,
      para_imovel_id integer,
      observacao text,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_placa_movimentos_placa ON public.placa_movimentos (placa_id, id DESC)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_placa_movimentos_nao_muda_row
    BEFORE UPDATE OR DELETE ON public.placa_movimentos
    FOR EACH ROW EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_placa_movimentos_nao_muda_truncate
    BEFORE TRUNCATE ON public.placa_movimentos
    FOR EACH STATEMENT EXECUTE FUNCTION public.fn_bloquear_mutacao_append_only()
  `.execute(db);

  await sql`
    CREATE TABLE public.placa_minimos (
      material text NOT NULL CHECK (material IN ('lona', 'adesivo')),
      altura_cm integer NOT NULL CHECK (altura_cm > 0),
      comprimento_cm integer NOT NULL CHECK (comprimento_cm > 0),
      quantidade_minima integer NOT NULL CHECK (quantidade_minima >= 0),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (material, altura_cm, comprimento_cm)
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.placa_minimos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.placa_movimentos`.execute(db);
  await sql`DROP TABLE IF EXISTS public.placas`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_bloquear_alteracao_codigo_placa()`.execute(db);
}

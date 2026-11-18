import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.repasses (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      cobranca_id integer NOT NULL REFERENCES public.cobrancas(id) ON DELETE RESTRICT,
      baixa_id integer NOT NULL REFERENCES public.baixas(id) ON DELETE RESTRICT,
      proprietario_pessoa_id integer NOT NULL REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      cota_pb integer NOT NULL CHECK (cota_pb > 0 AND cota_pb <= 10000),
      base_centavos bigint NOT NULL CHECK (base_centavos >= 0),
      taxa_administracao_centavos bigint NOT NULL CHECK (taxa_administracao_centavos >= 0),
      irrf_centavos bigint NOT NULL CHECK (irrf_centavos >= 0),
      valor_liquido_centavos bigint NOT NULL CHECK (valor_liquido_centavos >= 0),
      status text NOT NULL DEFAULT 'previsto' CHECK (
        status IN ('previsto', 'autorizado', 'transferido', 'cancelado')
      ),
      previsto_para date NOT NULL,
      autorizado_em timestamptz,
      autorizado_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      transferido_em timestamptz,
      transferido_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_repasses_cobranca_proprietario
    ON public.repasses (cobranca_id, proprietario_pessoa_id)
    WHERE status <> 'cancelado'
  `.execute(db);

  await sql`
    CREATE INDEX idx_repasses_status_previsto
    ON public.repasses (status, previsto_para)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_repasses_versao
    BEFORE UPDATE ON public.repasses
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE OR REPLACE FUNCTION public.fn_checa_repasse_cobranca_paga()
    RETURNS trigger AS $$
    DECLARE
      v_status text;
    BEGIN
      IF NEW.status <> 'cancelado' THEN
        SELECT status INTO v_status FROM public.cobrancas WHERE id = NEW.cobranca_id;
        IF v_status IS NULL OR v_status <> 'paga' THEN
          RAISE EXCEPTION 'REGRA_NEGOCIO: repasse só permitido para cobrança com status paga';
        END IF;
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_repasses_cobranca_paga
    BEFORE INSERT ON public.repasses
    FOR EACH ROW EXECUTE FUNCTION public.fn_checa_repasse_cobranca_paga()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TRIGGER IF EXISTS trg_repasses_cobranca_paga ON public.repasses`.execute(db);
  await sql`DROP FUNCTION IF EXISTS public.fn_checa_repasse_cobranca_paga()`.execute(db);
  await sql`DROP TABLE IF EXISTS public.repasses`.execute(db);
}

import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.cobrancas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE RESTRICT,
      competencia text NOT NULL CHECK (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      vencimento_base date NOT NULL,
      vencimento_efetivo date NOT NULL,
      valor_nominal_centavos bigint NOT NULL CHECK (valor_nominal_centavos >= 0),
      pro_rata boolean NOT NULL DEFAULT false,
      dias_vigencia integer NOT NULL CHECK (dias_vigencia BETWEEN 1 AND 31),
      dias_mes integer NOT NULL CHECK (dias_mes BETWEEN 28 AND 31),
      status text NOT NULL DEFAULT 'aberta' CHECK (
        status IN ('aberta', 'atrasada', 'paga', 'cancelada')
      ),
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      UNIQUE (contrato_id, competencia)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_cobrancas_competencia_status
    ON public.cobrancas (competencia, status)
  `.execute(db);

  await sql`
    CREATE INDEX idx_cobrancas_contrato
    ON public.cobrancas (contrato_id)
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_cobrancas_versao
    BEFORE UPDATE ON public.cobrancas
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.cobranca_itens (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      cobranca_id integer NOT NULL REFERENCES public.cobrancas(id) ON DELETE CASCADE,
      tipo text NOT NULL CHECK (
        tipo IN (
          'aluguel',
          'iptu',
          'condominio',
          'seguro',
          'reembolso_manutencao',
          'recobranca_despesa',
          'credito_abatimento',
          'outro'
        )
      ),
      descricao text NOT NULL CHECK (length(trim(descricao)) > 0),
      valor_centavos bigint NOT NULL,
      repassavel boolean NOT NULL DEFAULT false,
      recobrado_de_despesa_id integer,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT chk_cobranca_itens_valor CHECK (
        (tipo = 'credito_abatimento' AND valor_centavos < 0)
        OR (tipo <> 'credito_abatimento' AND valor_centavos > 0)
      )
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_cobranca_itens_cobranca
    ON public.cobranca_itens (cobranca_id)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.cobranca_itens`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_cobrancas_versao ON public.cobrancas`.execute(db);
  await sql`DROP TABLE IF EXISTS public.cobrancas`.execute(db);
}

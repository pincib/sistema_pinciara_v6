import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.seguros (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE CHECK (codigo ~ '^SE\\d+$'),
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      contrato_id integer REFERENCES public.contratos(id) ON DELETE RESTRICT,
      seguradora text NOT NULL CHECK (length(trim(seguradora)) >= 2),
      apolice text NOT NULL CHECK (length(trim(apolice)) >= 2),
      vigencia_inicio text NOT NULL CHECK (vigencia_inicio ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      vigencia_fim text NOT NULL CHECK (vigencia_fim ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      cobertura_centavos bigint NOT NULL CHECK (cobertura_centavos > 0),
      premio_centavos bigint NOT NULL CHECK (premio_centavos > 0),
      estado text NOT NULL DEFAULT 'ativo' CHECK (
        estado IN ('ativo', 'a_vencer', 'vencido', 'cancelado')
      ),
      alerta_enviado_em timestamptz,
      motivo_cancelamento text,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      deletado_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CHECK (vigencia_fim > vigencia_inicio)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_seguros_imovel_vigencia
    ON public.seguros (imovel_id, vigencia_fim)
    WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_seguros_versao
    BEFORE UPDATE ON public.seguros
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.seguro_sinistros (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      seguro_id integer NOT NULL REFERENCES public.seguros(id) ON DELETE CASCADE,
      numero text NOT NULL CHECK (length(trim(numero)) >= 1),
      data_ocorrencia text NOT NULL CHECK (data_ocorrencia ~ '^\\d{4}-\\d{2}-\\d{2}$'),
      descricao text NOT NULL CHECK (length(trim(descricao)) >= 3),
      valor_reclamado_centavos bigint NOT NULL DEFAULT 0 CHECK (valor_reclamado_centavos >= 0),
      valor_indenizado_centavos bigint CHECK (
        valor_indenizado_centavos IS NULL OR valor_indenizado_centavos >= 0
      ),
      estado text NOT NULL DEFAULT 'aberto' CHECK (estado IN ('aberto', 'liquidado', 'recusado')),
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.seguro_sinistros`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_seguros_versao ON public.seguros`.execute(db);
  await sql`DROP INDEX IF EXISTS public.idx_seguros_imovel_vigencia`.execute(db);
  await sql`DROP TABLE IF EXISTS public.seguros`.execute(db);
}

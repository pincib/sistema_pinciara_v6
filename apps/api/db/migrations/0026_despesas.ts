import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.despesas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE,
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      contrato_id integer REFERENCES public.contratos(id) ON DELETE RESTRICT,
      categoria text NOT NULL CHECK (
        categoria IN ('iptu', 'condominio', 'agua', 'energia', 'seguro', 'manutencao', 'taxa', 'outra')
      ),
      descricao text NOT NULL CHECK (length(trim(descricao)) > 0),
      valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
      vencimento date NOT NULL,
      competencia char(7) NOT NULL CHECK (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
      favorecido text NOT NULL CHECK (length(trim(favorecido)) > 0),
      favorecido_id integer REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      recobrar boolean NOT NULL DEFAULT false,
      recorrencia_id integer,
      status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'paga', 'cancelada')),
      paga_em date,
      motivo_cancelamento text,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT chk_despesa_recobrar_contrato CHECK (NOT recobrar OR contrato_id IS NOT NULL)
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_despesas_imovel_competencia
    ON public.despesas (imovel_id, competencia, status)
  `.execute(db);

  await sql`
    CREATE INDEX idx_despesas_contrato_recobrar
    ON public.despesas (contrato_id, competencia)
    WHERE recobrar = true AND status <> 'cancelada'
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_despesas_versao
    BEFORE UPDATE ON public.despesas
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    ALTER TABLE public.cobranca_itens
    ADD CONSTRAINT fk_cobranca_itens_despesa
    FOREIGN KEY (recobrado_de_despesa_id)
    REFERENCES public.despesas(id) ON DELETE RESTRICT
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_cobranca_itens_recobrado_despesa
    ON public.cobranca_itens (recobrado_de_despesa_id)
    WHERE recobrado_de_despesa_id IS NOT NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.uq_cobranca_itens_recobrado_despesa`.execute(db);
  await sql`ALTER TABLE public.cobranca_itens DROP CONSTRAINT IF EXISTS fk_cobranca_itens_despesa`.execute(
    db,
  );
  await sql`DROP TABLE IF EXISTS public.despesas`.execute(db);
}

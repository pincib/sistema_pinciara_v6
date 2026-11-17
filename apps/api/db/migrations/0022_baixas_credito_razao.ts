import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.baixas (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      cobranca_id integer NOT NULL REFERENCES public.cobrancas(id) ON DELETE RESTRICT,
      data_pagamento date NOT NULL,
      forma text NOT NULL CHECK (forma IN ('pix', 'ted', 'boleto', 'dinheiro', 'transferencia', 'cheque', 'outro')),
      valor_nominal_centavos bigint NOT NULL CHECK (valor_nominal_centavos >= 0),
      multa_centavos bigint NOT NULL DEFAULT 0 CHECK (multa_centavos >= 0),
      juros_centavos bigint NOT NULL DEFAULT 0 CHECK (juros_centavos >= 0),
      total_devido_centavos bigint NOT NULL CHECK (total_devido_centavos >= 0),
      valor_pago_centavos bigint NOT NULL CHECK (valor_pago_centavos > 0),
      excedente_centavos bigint NOT NULL DEFAULT 0 CHECK (excedente_centavos >= 0),
      status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'estornada')),
      origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'conciliacao')),
      motivo_estorno text,
      estornado_em timestamptz,
      estornado_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      observacoes text,
      registrado_por integer REFERENCES public.usuarios(id) ON DELETE RESTRICT,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_baixas_cobranca_ativa
    ON public.baixas (cobranca_id)
    WHERE status = 'ativa'
  `.execute(db);

  await sql`
    CREATE INDEX idx_baixas_cobranca
    ON public.baixas (cobranca_id, criado_em DESC)
  `.execute(db);

  await sql`
    CREATE TABLE public.creditos_contrato (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      contrato_id integer NOT NULL REFERENCES public.contratos(id) ON DELETE RESTRICT,
      baixa_origem_id integer NOT NULL REFERENCES public.baixas(id) ON DELETE RESTRICT,
      valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
      saldo_centavos bigint NOT NULL CHECK (saldo_centavos >= 0),
      status text NOT NULL DEFAULT 'disponivel' CHECK (status IN ('disponivel', 'utilizado', 'estornado')),
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_creditos_contrato
    ON public.creditos_contrato (contrato_id, status)
  `.execute(db);

  await sql`
    CREATE TABLE public.razao (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      seq bigint NOT NULL UNIQUE CHECK (seq >= 1),
      data date NOT NULL,
      competencia char(7) NOT NULL CHECK (competencia ~ '^[0-9]{4}-[0-9]{2}$'),
      tipo text NOT NULL CHECK (tipo IN ('recebimento_aluguel', 'estorno', 'repasse_proprietario', 'despesa_imovel', 'ajuste')),
      categoria text NOT NULL CHECK (length(trim(categoria)) > 0),
      valor_centavos bigint NOT NULL,
      saldo_acumulado_centavos bigint NOT NULL,
      referencia_tipo text,
      referencia_id bigint,
      descricao text,
      criado_em timestamptz NOT NULL DEFAULT now(),
      hash_anterior char(64) NOT NULL,
      hash char(64) NOT NULL
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_razao_competencia
    ON public.razao (competencia, seq)
  `.execute(db);

  await sql`
    CREATE INDEX idx_razao_referencia
    ON public.razao (referencia_tipo, referencia_id)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS public.razao`.execute(db);
  await sql`DROP TABLE IF EXISTS public.creditos_contrato`.execute(db);
  await sql`DROP TABLE IF EXISTS public.baixas`.execute(db);
}

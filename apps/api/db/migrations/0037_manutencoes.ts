import { type Kysely, sql } from "kysely";

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE public.manutencoes (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      codigo text NOT NULL UNIQUE CHECK (codigo ~ '^MA\\d+$'),
      imovel_id integer NOT NULL REFERENCES public.imoveis(id) ON DELETE RESTRICT,
      contrato_id integer REFERENCES public.contratos(id) ON DELETE RESTRICT,
      categoria text NOT NULL DEFAULT 'geral' CHECK (length(trim(categoria)) >= 2),
      descricao text NOT NULL CHECK (length(trim(descricao)) >= 3),
      prioridade text NOT NULL DEFAULT 'media' CHECK (
        prioridade IN ('baixa', 'media', 'alta', 'urgente')
      ),
      responsavel_custo text NOT NULL CHECK (
        responsavel_custo IN ('proprietario', 'inquilino', 'imobiliaria')
      ),
      estado text NOT NULL DEFAULT 'aberta' CHECK (
        estado IN ('aberta', 'aguardando_aprovacao', 'aprovada', 'em_execucao', 'concluida', 'cancelada')
      ),
      teto_aplicado_centavos bigint NOT NULL DEFAULT 50000 CHECK (teto_aplicado_centavos >= 0),
      prestador_id integer REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      despesa_id integer REFERENCES public.despesas(id) ON DELETE SET NULL,
      cobranca_id integer REFERENCES public.cobrancas(id) ON DELETE SET NULL,
      recorrente boolean NOT NULL DEFAULT false,
      observacoes text,
      versao integer NOT NULL DEFAULT 1,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      deletado_em timestamptz,
      criado_em timestamptz NOT NULL DEFAULT now(),
      atualizado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE INDEX idx_manutencoes_imovel_categoria
    ON public.manutencoes (imovel_id, categoria, criado_em DESC)
    WHERE deletado_em IS NULL
  `.execute(db);

  await sql`
    CREATE TRIGGER trg_manutencoes_versao
    BEFORE UPDATE ON public.manutencoes
    FOR EACH ROW EXECUTE FUNCTION public.fn_atualiza_versao()
  `.execute(db);

  await sql`
    CREATE TABLE public.manutencao_orcamentos (
      id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      manutencao_id integer NOT NULL REFERENCES public.manutencoes(id) ON DELETE CASCADE,
      fornecedor_pessoa_id integer NOT NULL REFERENCES public.pessoas(id) ON DELETE RESTRICT,
      valor_centavos bigint NOT NULL CHECK (valor_centavos > 0),
      descricao text,
      aprovado boolean NOT NULL DEFAULT false,
      aprovado_por text CHECK (aprovado_por IS NULL OR aprovado_por IN ('sistema', 'proprietario')),
      justificativa text CHECK (
        aprovado_por <> 'proprietario' OR length(trim(coalesce(justificativa, ''))) >= 3
      ),
      aprovado_em timestamptz,
      criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
      criado_em timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX uq_manutencao_orcamento_aprovado
    ON public.manutencao_orcamentos (manutencao_id)
    WHERE aprovado = true
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS public.uq_manutencao_orcamento_aprovado`.execute(db);
  await sql`DROP TABLE IF EXISTS public.manutencao_orcamentos`.execute(db);
  await sql`DROP TRIGGER IF EXISTS trg_manutencoes_versao ON public.manutencoes`.execute(db);
  await sql`DROP TABLE IF EXISTS public.manutencoes`.execute(db);
}
